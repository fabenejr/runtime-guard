'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const windows = require('./windows');
const { plan, loadData, stable } = require('./policy');

function createGuard({
  home = path.join(os.homedir(), '.node-guard'),
  adapter = windows,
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
    fs.mkdirSync(home, { recursive: true });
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
    if (!stable(v) || !versions.includes(v)) throw Error('Version is not installed.');
    return v;
  }
  function globals(pkgs) {
    return Object.fromEntries([...pkgs].map(([name, info]) => [name, info.version]));
  }
  async function doctor(options = {}) {
    const versions = adapter.list();
    const current = adapter.current();
    const data = await fetchData();
    return versions.map((v) => ({
      ...plan(v, data, options),
      active: v === current,
      npm: adapter.hasNpm(v),
      globals: globals(adapter.inventory(v)),
    }));
  }
  function snapshot({ force = false } = {}) {
    return locked(() => {
      if (!force && fs.existsSync(file('globals')))
        throw Error('Snapshot already exists. Use --force to replace it.');
      const version = installed();
      if (!adapter.hasNpm(version)) throw Error('Source installation is missing npm.');
      const source = adapter.inventory(version);
      const wanted = globals(source);
      windows.pending(wanted, source);
      save('globals', wanted);
      return { version, path: file('globals'), globals: wanted };
    });
  }
  function sync(version) {
    return locked(async () => {
      const v = installed(version);
      const wanted = read('globals');
      windows.pending(wanted, adapter.inventory(v));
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
    return locked(async () => {
      const from = installed();
      const decision = plan(from, await fetchData(), options);
      const to = decision.target;
      if (!to) return decision;
      if (!adapter.hasNpm(from)) throw Error('Source installation is missing npm.');
      const source = adapter.inventory(from);
      const wanted = fs.existsSync(file('globals')) ? read('globals') : {};
      windows.pending(wanted, source);
      for (const name of source.keys()) {
        if (!Object.hasOwn(wanted, name))
          throw Error('Unlisted global package: ' + name + '. Run guard globals snapshot.');
      }
      ensureCurrent(from);
      const fresh = !adapter.list().includes(to);
      if (fresh) {
        try {
          adapter.install(to);
        } finally {
          if (adapter.current() === to) adapter.activate(from, {});
        }
      }
      ensureCurrent(from);
      await adapter.verify(to);
      adapter.sync(to, wanted);
      switchTo(from, to, wanted);
      try {
        save('rollback', { from, to });
      } catch (error) {
        if (adapter.current() === to) adapter.activate(from, {});
        throw error;
      }
      return { from, to, status: 'Updated' };
    });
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
  return { doctor, snapshot, sync, update, rollback, projects };
}
module.exports = { createGuard, plan, loadData, runtimes: require('./runtimes').runtimes };
