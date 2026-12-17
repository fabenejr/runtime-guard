'use strict';
const fs = require('node:fs');
const { join, isAbsolute } = require('node:path');
const { homedir } = require('node:os');
const { createHash, randomUUID } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const semver = require('semver');
const { layout, get } = require('./common');
const { stable } = require('./policy');

async function digest(file) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

function unix(root = process.env.NVM_DIR || join(homedir(), '.nvm')) {
  const versions = join(root, 'versions', 'node');
  const alias = join(root, 'alias', 'default');
  const dir = (v) => {
    if (!stable(v)) throw Error('Expected an exact Node version');
    return join(versions, 'v' + v);
  };
  const { run, binary, check, inventory, hasNpm, sync } = layout(root, dir);
  function list() {
    return fs
      .readdirSync(versions, { withFileTypes: true })
      .filter(
        (e) =>
          e.isDirectory() &&
          e.name.startsWith('v') &&
          stable(e.name.slice(1)) &&
          fs.existsSync(binary(e.name.slice(1))),
      )
      .map((e) => e.name.slice(1))
      .sort(semver.rcompare);
  }
  function current() {
    if (!fs.existsSync(alias) || !fs.lstatSync(alias).isFile()) return null;
    const value = fs.readFileSync(alias, 'utf8').trim().replace(/^v/, '');
    return stable(value) ? value : null;
  }
  function activate(v) {
    if (!current() || !list().includes(v))
      throw Error('An exact nvm default and installed target are required.');
    const tmp = alias + '.' + randomUUID();
    fs.writeFileSync(tmp, 'v' + v + '\n', { mode: 0o600, flag: 'wx' });
    fs.renameSync(tmp, alias);
    if (current() !== v) throw Error('Default alias verification failed');
  }
  // The distribution checksum covers the archive. Compare existing binaries
  // with a freshly verified extraction before running them.
  async function prepare(v, install) {
    const dest = dir(v);
    if (!['linux', 'darwin'].includes(process.platform) || !['arm64', 'x64'].includes(process.arch))
      throw Error('Unsupported operating system or architecture');
    if (process.platform === 'linux' && !process.report.getReport().header.glibcVersionRuntime)
      throw Error('Node management requires glibc on Linux');
    const base = 'https://nodejs.org/dist/v' + v + '/';
    const name = 'node-v' + v + '-' + process.platform + '-' + process.arch + '.tar.gz';
    const sums = await get(base + 'SHASUMS256.txt');
    const tmp = fs.mkdtempSync(join(versions, '.guard-'));
    try {
      const archive = join(tmp, name);
      const response = await fetch(base + name, {
        redirect: 'error',
        signal: AbortSignal.timeout(120000),
      });
      if (!response.ok) throw Error('Cannot download ' + name);
      await pipeline(response.body, fs.createWriteStream(archive, { flags: 'wx' }));
      if (!sums.split(/\r?\n/).includes((await digest(archive)) + '  ' + name))
        throw Error('Archive checksum mismatch');
      const stage = join(tmp, 'stage');
      fs.mkdirSync(stage);
      run('/usr/bin/tar', ['-xzf', archive, '-C', stage, '--strip-components=1']);
      if (install) {
        if (fs.existsSync(dest)) throw Error('Destination already exists');
        fs.renameSync(stage, dest);
      } else if ((await digest(binary(v))) !== (await digest(join(stage, 'bin', 'node'))))
        throw Error('Node binary differs from official release');
      check(v);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
  return {
    manager: 'nvm-sh',
    available: () => isAbsolute(root) && fs.existsSync(versions) && list().length > 0,
    current,
    list,
    activate,
    hasNpm,
    inventory,
    sync,
    install: (v) => prepare(v, true),
    verify: (v) => prepare(v, false),
    verifiedInstall: true,
  };
}
module.exports = { unix };
