'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { pending } = require('./common');
const { runtimes } = require('./runtimes');
function systemAdapter() {
  const adapter = process.platform === 'win32' ? require('./windows') : require('./unix').unix();
  if (adapter.available()) return adapter;
  return {
    manager: 'standalone',
    list: () => [process.versions.node],
    current: () => process.versions.node,
  };
}
const { plan, loadData, stable } = require('./policy');

function createGuard({
  home = path.join(os.homedir(), '.node-guard'),
  adapter = systemAdapter(),
  fetchData = loadData,
} = {}) {
  const file = (name) => path.join(home, name + '.json');
  const read = (name) => JSON.parse(fs.readFileSync(file(name), 'utf8'));
  function save(name, data) {
    const tmp = file(name) + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    fs.renameSync(tmp, file(name));
  }
  async function locked(fn) {
    if (adapter.manager === 'standalone')
      throw Error('Read-only mode. Install nvm-sh or NVM for Windows 2.x to manage Node.');
    fs.mkdirSync(home, { recursive: true, mode: 0o700 });
    const lock = path.join(home, 'guard.lock');
    const fd = fs.openSync(lock, 'wx');
    try {
      return await fn();
    } finally {
      fs.closeSync(fd);
      fs.unlinkSync(lock);
    }
  }
  function installed(version) {
    const versions = adapter.list();
    const v = version ?? adapter.current();
    if (!v)
      throw Error(
        'Pin an exact default before managing Node. Run nvm alias default X.Y.Z with an installed version.',
      );
    if (!stable(v) || !versions.includes(v)) throw Error('Version is not installed.');
    return v;
  }
  function globals(pkgs) {
    return Object.fromEntries([...pkgs].map(([name, info]) => [name, info.version]));
  }
  function savedTools() {
    if (!fs.existsSync(file('globals')))
      throw Error('No saved tools. Run guard globals snapshot first.');
    const wanted = read('globals');
    pending(wanted, new Map());
    return wanted;
  }
  function compare(wanted, found) {
    const names = new Set([...Object.keys(wanted), ...found.keys()]);
    return [...names].sort().map((name) => {
      const saved = Object.hasOwn(wanted, name) ? wanted[name] : null;
      const pkg = found.get(name);
      const state = !saved
        ? 'Extra'
        : !pkg
          ? 'Missing'
          : pkg.linked
            ? 'Linked'
            : pkg.version !== saved
              ? 'Conflict'
              : 'Ready';
      return { name, saved, installed: pkg?.version ?? null, state };
    });
  }
  async function diff(version) {
    if (!adapter.inventory) throw Error('A supported Node version manager is required.');
    const v = installed(version);
    return {
      version: v,
      npm: adapter.hasNpm(v),
      tools: compare(savedTools(), adapter.inventory(v)),
    };
  }
  async function doctor(options = {}) {
    const versions = adapter.list();
    const current = adapter.current();
    const data = await fetchData();
    return versions.map((v) => ({
      ...plan(v, data, options),
      runtime: 'Node.js',
      active: v === current,
      manager: adapter.manager,
      npm: adapter.hasNpm?.(v),
      globals: adapter.inventory ? globals(adapter.inventory(v)) : undefined,
    }));
  }
  async function audit(options = {}) {
    const [nodes, tools] = await Promise.all([doctor(options), runtimes()]);
    return [...nodes, ...tools];
  }
  function snapshot({ force = false } = {}) {
    return locked(() => {
      if (!force && fs.existsSync(file('globals')))
        throw Error('Snapshot already exists. Use --force to replace it.');
      const version = installed();
      if (!adapter.hasNpm(version)) throw Error('Source installation is missing npm.');
      const source = adapter.inventory(version);
      const wanted = globals(source);
      pending(wanted, source);
      save('globals', wanted);
      return { version, path: file('globals'), globals: wanted };
    });
  }
  function sync(version) {
    return locked(async () => {
      const v = installed(version);
      const wanted = savedTools();
      if (!adapter.hasNpm(v)) throw Error('Target installation is missing npm.');
      pending(wanted, adapter.inventory(v));
      await adapter.verify(v);
      adapter.sync(v, wanted);
      return { version: v, globals: wanted };
    });
  }
  function ensureCurrent(expected) {
    if (adapter.current() !== expected) throw Error('NVM default changed during the operation.');
  }
  function switchTo(from, to, wanted) {
    ensureCurrent(from);
    try {
      adapter.activate(to, wanted);
    } catch (error) {
      if (adapter.current() === to) adapter.activate(from, {});
      throw error;
    }
  }
  function update(options = {}) {
    async function execute() {
      if (adapter.manager === 'standalone')
        throw Error('Read-only mode. Install nvm-sh or NVM for Windows 2.x to manage Node.');
      const from = installed();
      const decision = plan(from, await fetchData(), {
        ...options,
        platform: process.platform,
        arch: process.arch,
      });
      const to = decision.target;
      if (!to) return decision;
      if (!adapter.hasNpm(from)) throw Error('Source installation is missing npm.');
      const source = adapter.inventory(from);
      const hasSnapshot = fs.existsSync(file('globals'));
      const needsSnapshot = !hasSnapshot && source.size > 0;
      const wanted = hasSnapshot ? savedTools() : options.dryRun ? globals(source) : {};
      pending(wanted, source);
      for (const name of source.keys()) {
        if (!Object.hasOwn(wanted, name))
          throw Error('Unlisted global package: ' + name + '. Run guard globals snapshot.');
      }
      ensureCurrent(from);
      const fresh = !adapter.list().includes(to);
      if (!fresh && !adapter.hasNpm(to)) throw Error('Target installation is missing npm.');
      const found = fresh ? new Map() : adapter.inventory(to);
      pending(wanted, found);
      if (options.dryRun)
        return {
          from,
          to,
          dryRun: true,
          needsSnapshot,
          fresh,
          security: decision.security,
          tools: compare(wanted, found),
          patchOnly: !!options.patchOnly,
        };
      if (fresh) {
        try {
          await adapter.install(to);
        } finally {
          if (adapter.current() === to) adapter.activate(from, {});
        }
      }
      ensureCurrent(from);
      if (!fresh || !adapter.verifiedInstall) await adapter.verify(to);
      adapter.sync(to, wanted);
      switchTo(from, to, wanted);
      try {
        save('rollback', { from, to });
      } catch (error) {
        if (adapter.current() === to) adapter.activate(from, {});
        throw error;
      }
      return { from, to, status: 'Updated' };
    }
    return options.dryRun ? execute() : locked(execute);
  }
  function rollback() {
    return locked(async () => {
      const { from, to } = read('rollback');
      if (!stable(from) || !stable(to) || from.split('.')[0] !== to.split('.')[0])
        throw Error('Invalid rollback history.');
      installed(from);
      ensureCurrent(to);
      await adapter.verify(from);
      switchTo(to, from, {});
      fs.unlinkSync(file('rollback'));
      return { from: to, to: from, status: 'Restored' };
    });
  }
  async function projects(paths) {
    const data = await fetchData();
    return paths.map((dir) => {
      const location = path.resolve(dir, '.nvmrc');
      const value = fs.readFileSync(location, 'utf8').trim().replace(/^v/, '');
      return {
        location,
        ...(stable(value)
          ? plan(value, data)
          : { version: value, status: 'Alias or range requires manual review' }),
      };
    });
  }
  return { audit, doctor, snapshot, diff, sync, update, rollback, projects };
}
module.exports = { createGuard, plan, loadData, runtimes };
