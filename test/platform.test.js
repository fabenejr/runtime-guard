'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const { join } = require('node:path');
const { plan, riskExitCode } = require('../lib/policy');
const { unix } = require('../lib/unix');
const { createGuard } = require('..');

test('matches the host archive format and advisory platform', () => {
  const data = {
    schedule: { v24: { end: '2030-01-01' } },
    releases: [
      {
        version: 'v24.9.3',
        date: '2026-01-01',
        files: ['linux-x64', 'osx-arm64-tar', 'win-x64-zip'],
        lts: true,
      },
    ],
    advisories: [{ vulnerable: '24.x', patched: '^24.9.4', affectedEnvironments: ['darwin'] }],
  };
  const run = (platform, arch) => plan('24.9.2', data, { platform, arch, today: '2026-02-01' });
  assert.equal(run('linux', 'x64').target, '24.9.3');
  assert.equal(run('win32', 'x64').target, '24.9.3');
  assert.equal(run('linux', 'arm64').target, undefined);
  assert.equal(run('darwin', 'arm64').blocked.length, 1);
});
test('CI distinguishes unknown results, exposure and optional upgrades', () => {
  assert.equal(riskExitCode([{ status: 'Lookup unavailable' }]), 1);
  assert.equal(riskExitCode([{ status: 'End of life' }]), 2);
  assert.equal(riskExitCode([{ security: ['v24.9.3'] }]), 2);
  assert.equal(riskExitCode([{ issues: [{}] }]), 2);
  assert.equal(riskExitCode([{ status: 'Update available' }]), 0);
});
test('preserves floating nvm aliases and inventories scoped packages', async (t) => {
  const home = fs.mkdtempSync(join(os.tmpdir(), 'guard-fixture-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const root = join(home, 'versions', 'node', 'v24.9.2');
  const pkg = join(root, 'lib', 'node_modules', '@example', 'cli');
  fs.mkdirSync(pkg, { recursive: true });
  fs.writeFileSync(
    join(pkg, 'package.json'),
    JSON.stringify({ name: '@example/cli', version: '1.0.0' }),
  );
  fs.mkdirSync(join(root, 'bin'));
  fs.writeFileSync(join(root, 'bin', 'node'), '');
  fs.mkdirSync(join(home, 'alias'));
  const alias = join(home, 'alias', 'default');
  fs.writeFileSync(alias, 'lts/*');
  const adapter = unix(home);
  const guard = createGuard({ adapter, home });
  assert.deepEqual(adapter.list(), ['24.9.2']);
  assert.equal(adapter.current(), null);
  await assert.rejects(guard.update(), /exact default/);
  assert.equal(fs.readFileSync(alias, 'utf8'), 'lts/*');
  fs.writeFileSync(alias, '24.9.2');
  assert.equal(adapter.current(), '24.9.2');
  assert.equal(adapter.inventory('24.9.2').get('@example/cli').version, '1.0.0');
});
test('standalone mode reports the running Node and declines mutations', async () => {
  const adapter = {
    manager: 'standalone',
    current: () => process.versions.node,
    list: () => [process.versions.node],
  };
  const guard = createGuard({
    adapter,
    fetchData: async () => ({ schedule: {}, releases: [], advisories: [] }),
  });
  assert.equal((await guard.doctor())[0].version, process.versions.node);
  await assert.rejects(guard.update(), /Read-only/);
});
