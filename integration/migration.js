'use strict';
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const { createGuard } = require('..');
const { artifact } = require('../lib/policy');

async function main() {
  if (process.env.GITHUB_ACTIONS !== 'true' || process.env.RUNNER_ENVIRONMENT !== 'github-hosted')
    throw Error('Only run this test on disposable GitHub-hosted runners');
  const from = '24.23.0';
  const to = '24.24.0';
  const win = process.platform === 'win32';
  const root = win
    ? join(process.env.LOCALAPPDATA, 'Author Software', 'nvm', 'installs')
    : join(process.env.NVM_DIR, 'versions', 'node');
  const command = (v) =>
    win ? join(root, 'v' + v, 'node.exe') : join(root, 'v' + v, 'bin', 'node');
  const guard = createGuard({
    home: join(process.env.RUNNER_TEMP, 'guard-state'),
    fetchData: async () => ({
      schedule: { v24: { end: '2099-01-01' } },
      advisories: [],
      releases: [
        {
          version: 'v' + to,
          date: '2026-12-07',
          lts: true,
          files: [artifact(process.platform, process.arch)],
        },
      ],
    }),
  });
  const npm = join(root, 'v' + from, win ? '' : 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js');
  execFileSync(
    command(from),
    [
      npm,
      'install',
      '--global',
      '--prefix',
      join(root, 'v' + from),
      '--ignore-scripts',
      '--no-fund',
      '--no-audit',
      'semver@7.8.6',
    ],
    { stdio: 'inherit' },
  );
  const snapshot = await guard.snapshot();
  assert.equal(snapshot.version, from);
  assert.equal(snapshot.globals.semver, '7.8.6');
  const preview = await guard.update({ dryRun: true });
  assert.equal(preview.to, to);
  assert.equal(preview.tools.find((tool) => tool.name === 'semver').state, 'Missing');
  assert.equal((await guard.doctor()).find((i) => i.active).version, from);
  assert.equal((await guard.update()).to, to);
  assert.equal((await guard.diff(to)).tools.find((tool) => tool.name === 'semver').state, 'Ready');
  const report = await guard.doctor();
  assert.equal(report.find((i) => i.active).globals.semver, '7.8.6');
  const tool = join(root, 'v' + to, win ? '' : 'lib', 'node_modules', 'semver', 'bin', 'semver.js');
  assert.equal(execFileSync(command(to), [tool, '1.2.3'], { encoding: 'utf8' }).trim(), '1.2.3');
  assert.equal((await guard.rollback()).to, from);
  assert.equal((await guard.doctor()).find((i) => i.active).version, from);
  console.log('Real Node upgrade, global migration and rollback passed on ' + process.platform);
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
