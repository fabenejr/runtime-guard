'use strict';
const fs = require('node:fs');
const path = require('node:path');

const { createHash } = require('node:crypto');
const { join } = path;
const root = join(
  process.env.LOCALAPPDATA || require('node:os').homedir(),
  'Author Software',
  'nvm',
);
const dir = (v) => join(root, 'installs', 'v' + v);
const { layout, get } = require('./common');
const { sync, run, inventory, check, binary, hasNpm } = layout(root, dir, true);
const nvm = (...args) => run(join(root, 'nvm.exe'), args);
function current() {
  const v = /^Default\s*:\s*v(\d+\.\d+\.\d+)\s*$/m.exec(nvm('default'))?.[1];
  if (!v) throw Error('Unable to identify the NVM default.');
  return v;
}
async function verify(v) {
  const sums = await get('https://nodejs.org/dist/v' + v + '/SHASUMS256.txt');
  const hash = createHash('sha256')
    .update(fs.readFileSync(binary(v)))
    .digest('hex');
  if (!sums.split(/\r?\n/).includes(hash + '  win-' + process.arch + '/node.exe'))
    throw Error('SHA-256 mismatch for ' + v);
  check(v);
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

  verify,
  sync,
  activate,
  manager: 'nvm-windows',
  available: () => fs.existsSync(join(root, 'nvm.exe')),
  hasNpm,
  install: (v) => nvm('install', 'version', v, '--no-cache'),
};
