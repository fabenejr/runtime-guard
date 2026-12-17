'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { join } = path;
const stable = /^\d+\.\d+\.\d+$/;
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
function layout(root, dir, win = false) {
  const modules = (v) => (win ? join(dir(v), 'node_modules') : join(dir(v), 'lib', 'node_modules'));
  const cli = (v) => join(modules(v), 'npm', 'bin', 'npm-cli.js');
  const binary = (v) => (win ? join(dir(v), 'node.exe') : join(dir(v), 'bin', 'node'));
  const run = (file, args) =>
    execFileSync(file, args, {
      cwd: root,
      encoding: 'utf8',
      timeout: 300000,
      windowsHide: true,
    }).trim();
  function inventory(v) {
    const base = modules(v);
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
        if (
          !/^[\w.-]+$/.test(bin) ||
          !fs.existsSync(win ? join(dir(v), bin + '.cmd') : join(dir(v), 'bin', bin))
        )
          throw Error('Missing command: ' + bin);
      }
    }
    if (wanted.typescript)
      run(binary(v), [join(modules(v), 'typescript', 'bin', 'tsc'), '--version']);
  }

  function check(v) {
    if (run(binary(v), ['--version']) !== 'v' + v || !run(binary(v), [cli(v), '--version']))
      throw Error('Node or npm verification failed');
  }
  return { sync, run, inventory, check, binary, hasNpm: (v) => fs.existsSync(cli(v)) };
}
module.exports = { layout, pending, get };
