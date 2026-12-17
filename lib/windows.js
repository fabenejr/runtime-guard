'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { join } = path;
const root = join(
  process.env.LOCALAPPDATA || require('node:os').homedir(),
  'Author Software',
  'nvm',
);
const dir = (v) => join(root, 'installs', 'v' + v);
const cli = (v) => join(dir(v), 'node_modules', 'npm', 'bin', 'npm-cli.js');
const binary = (v) => join(dir(v), 'node.exe');
const stable = /^\d+\.\d+\.\d+$/;
const run = (file, args) =>
  execFileSync(file, args, {
    cwd: root,
    encoding: 'utf8',
    timeout: 300000,
    windowsHide: true,
  }).trim();
const nvm = (...args) => run(join(root, 'nvm.exe'), args);
function current() {
  const v = /^Default\s*:\s*v(\d+\.\d+\.\d+)\s*$/m.exec(nvm('default'))?.[1];
  if (!v) throw Error('Unable to identify the NVM default.');
  return v;
}
function inventory(v) {
  const base = join(dir(v), 'node_modules');
  const result = new Map();
  if (!fs.existsSync(base)) return result;
  for (const entry of fs.readdirSync(base)) {
    if (
      entry.startsWith('.') ||
      ['corepack', 'npm', 'node-guard-nvm', '@fabenejr/runtime-guard'].includes(entry)
    )
      continue;
    const names = entry.startsWith('@')
      ? fs.readdirSync(join(base, entry)).map((k) => entry + '/' + k)
      : [entry];
    for (const name of names) {
      if (name === '@fabenejr/runtime-guard') continue;
      const p = join(base, name);
      if (!fs.statSync(p).isDirectory()) continue;
      const data = JSON.parse(fs.readFileSync(join(p, 'package.json'), 'utf8'));
      if (data.name !== name || !stable.test(data.version)) throw Error('Review package ' + name);
      const bins =
        typeof data.bin === 'string' ? [name.split('/').pop()] : Object.keys(data.bin || {});
      result.set(name, { version: data.version, bins, linked: fs.lstatSync(p).isSymbolicLink() });
    }
  }
  return result;
}
function pending(wanted, found) {
  if (!wanted || typeof wanted !== 'object' || Array.isArray(wanted))
    throw Error('Invalid global package list');
  const missing = [];
  for (const [name, ver] of Object.entries(wanted)) {
    if (
      !/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(name) ||
      ['node', 'npm', 'corepack', 'npx', 'node-guard-nvm', '@fabenejr/runtime-guard'].includes(
        name,
      ) ||
      typeof ver !== 'string' ||
      !stable.test(ver)
    )
      throw Error('Invalid entry in globals.json');
    const pkg = found.get(name);
    if (!pkg) missing.push(name + '@' + ver);
    else if (pkg.version !== ver || pkg.linked)
      throw Error('Conflict for ' + name + '. Review globals.json.');
  }
  return missing;
}
async function get(url) {
  const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Error(url + ' HTTP ' + r.status);
  return r.text();
}
async function verify(v) {
  const sums = await get('https://nodejs.org/dist/v' + v + '/SHASUMS256.txt');
  const hash = createHash('sha256')
    .update(fs.readFileSync(binary(v)))
    .digest('hex');
  if (!sums.split(/\r?\n/).includes(hash + '  win-' + process.arch + '/node.exe'))
    throw Error('SHA-256 mismatch for ' + v);
  if (run(binary(v), ['--version']) !== 'v' + v || !run(binary(v), [cli(v), '--version']))
    throw Error('Node or npm verification failed');
}
function sync(v, wanted) {
  const missing = pending(wanted, inventory(v));
  if (missing.length)
    run(binary(v), [
      cli(v),
      'install',
      '--global',
      '--prefix',
      dir(v),
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--registry=https://registry.npmjs.org/',
      ...missing,
    ]);
  const found = inventory(v);
  if (pending(wanted, found).length) throw Error('Incomplete installation');
  for (const name of Object.keys(wanted)) {
    for (const bin of found.get(name).bins) {
      if (!/^[\w.-]+$/.test(bin) || !fs.existsSync(join(dir(v), bin + '.cmd')))
        throw Error('Missing command: ' + bin);
    }
  }
  if (wanted.typescript)
    run(binary(v), [join(dir(v), 'node_modules', 'typescript', 'bin', 'tsc'), '--version']);
}

function list() {
  if (process.platform !== 'win32' || !/^v2\./.test(nvm('version')))
    throw Error('Requires NVM for Windows 2.x in shim mode.');
  const versions = [...nvm('list').matchAll(/^\s*\*?\s*v?(\d+\.\d+\.\d+)(?=\s|$)/gm)].map(
    (m) => m[1],
  );
  if (!versions.includes(current())) throw Error('Inconsistent inventory.');
  return versions;
}
function activate(version, wanted) {
  nvm('use', 'version', version, '--no-install');
  if (current() !== version || run(join(root, '.shim', 'node.exe'), ['-v']) !== 'v' + version)
    throw Error('Shim did not switch to the requested version.');
  for (const [name, pkg] of inventory(version)) {
    if (!Object.hasOwn(wanted, name)) continue;
    for (const bin of pkg.bins) {
      if (!/^[\w.-]+$/.test(bin) || !fs.existsSync(join(root, '.shim', bin + '.exe')))
        throw Error('Missing shim: ' + bin);
    }
  }
  if (wanted.typescript) run(join(root, '.shim', 'tsc.exe'), ['--version']);
}
module.exports = {
  list,
  current,
  inventory,
  pending,
  verify,
  sync,
  activate,
  get,
  hasNpm: (v) => fs.existsSync(cli(v)),
  install: (v) => nvm('install', 'version', v, '--no-cache'),
};
