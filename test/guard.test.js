'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { plan, createGuard } = require('..');
const { pending } = require('../lib/common');
function data() {
  return {
    schedule: { v24: { end: '2030-01-01' } },
    advisories: [],
    releases: ['v26.1.0', 'v24.12.0-beta.0', 'v24.10.0', 'v24.9.2'].map((version) => ({
      version,
      files: [
        'win-' + process.arch + '-zip',
        'linux-' + process.arch,
        'osx-' + process.arch + '-tar',
      ],
      date: '2026-01-01',
      security: true,
      lts: true,
    })),
  };
}
const from = '24.9.1',
  to = '24.10.0';
const opts = { today: '2026-12-17' };
test('selects minor and patch updates and excludes majors and betas', () => {
  assert.equal(plan(from, data(), opts).target, to);
  assert.equal(plan(from, data(), { ...opts, patchOnly: true }).target, '24.9.2');
  assert.equal(plan(to, data(), opts).target, undefined);
});
test('blocks unsupported releases, non-LTS targets and host advisories', () => {
  const d = data();
  assert.equal(plan(from, d, { today: '2031-01-01' }).target, undefined);
  d.releases[2].lts = false;
  assert.equal(plan(from, d, opts).target, undefined);
  d.releases[2].lts = true;
  d.advisories.push({
    vulnerable: '24.x',
    patched: '^24.11.0',
    affectedEnvironments: [process.platform],
  });
  assert.equal(plan(from, d, opts).target, undefined);
  d.advisories[0].affectedEnvironments = ['aix'];
  assert.equal(plan(from, d, opts).target, to);
});
test('checks pinned packages, conflicts and invalid arguments', () => {
  const found = new Map([['typescript', { version: '6.0.3' }]]);
  assert.deepEqual(pending({ typescript: '6.0.3', '@org/pkg': '1.0.0' }, found), [
    '@org/pkg@1.0.0',
  ]);
  for (const entry of [
    { typescript: '6.0.2' },
    { '--force': '1.2.3' },
    { npm: '1.0.0' },
    { foo: 'latest' },
    null,
  ])
    assert.throws(() => pending(entry, found));
});
function setup(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-test-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const calls = [];
  let active = from;
  const versions = [from];
  const adapter = {
    list: () => versions,
    current: () => active,
    hasNpm: () => true,
    inventory: () => new Map([['neon', { version: '9.5.0' }]]),
    install: (v) => {
      calls.push('install');
      versions.push(v);
    },
    verify: () => calls.push('verify'),
    sync: (v, w) => {
      assert.equal(w.neon, '9.5.0');
      calls.push('sync');
    },
    activate: (v) => {
      active = v;
      calls.push(v);
    },
  };
  return { home, calls, adapter, g: createGuard({ home, adapter, fetchData: data }) };
}
test('first preview uses installed tools without authorizing migration', async (t) => {
  const { home, g, calls } = setup(t);
  const preview = await g.update({ ...opts, dryRun: true, patchOnly: true });
  assert.equal(preview.to, '24.9.2');
  assert.equal(preview.needsSnapshot, true);
  assert.equal(preview.tools[0].name, 'neon');
  assert.deepEqual(fs.readdirSync(home), []);
  await assert.rejects(g.update(opts), /snapshot/);
  assert.deepEqual(calls, []);
});
test('preview leaves the default, files and packages untouched', async (t) => {
  const { home, g, calls, adapter } = setup(t);
  await g.snapshot();
  const before = fs.readdirSync(home);
  const preview = await g.update({ ...opts, dryRun: true });
  assert.equal(preview.to, to);
  assert.equal(preview.tools[0].state, 'Missing');
  assert.equal((await g.diff()).tools[0].state, 'Ready');
  assert.deepEqual(calls, []);
  assert.equal(adapter.current(), from);
  assert.deepEqual(fs.readdirSync(home), before);
});
test('diff distinguishes a conflict from a missing package or an extra', async (t) => {
  const { g, adapter } = setup(t);
  await assert.rejects(g.diff(), /snapshot/);
  await g.snapshot();
  adapter.inventory = () =>
    new Map([
      ['neon', { version: '8.0.0' }],
      ['other', { version: '1.0.0' }],
    ]);
  assert.deepEqual(
    (await g.diff()).tools.map((t) => t.state),
    ['Conflict', 'Extra'],
  );
  await assert.rejects(g.update({ ...opts, dryRun: true }), /Conflict/);
});
test('snapshots, migrates and rolls back', async (t) => {
  const { g, calls, adapter } = setup(t);
  await assert.rejects(g.update(opts), /snapshot/);
  await g.snapshot();
  await assert.rejects(g.snapshot(), /already exists/);
  await g.update(opts);
  assert.deepEqual(calls, ['install', 'verify', 'sync', to]);
  await g.rollback();
  assert.equal(adapter.current(), from);
});
test('failed verification prevents activation', async (t) => {
  const { g, adapter } = setup(t);
  await g.snapshot();
  adapter.verify = () => {
    throw Error('hash');
  };
  await assert.rejects(g.update(opts), /hash/);
  assert.equal(adapter.current(), from);
});
test('shim failure restores the previous default', async (t) => {
  const { g, adapter } = setup(t);
  await g.snapshot();
  const activate = adapter.activate;
  adapter.activate = (v) => {
    activate(v);
    if (v === to) throw Error('shim');
  };
  await assert.rejects(g.update(opts), /shim/);
  assert.equal(adapter.current(), from);
});
test('reads .nvmrc without running project code', async (t) => {
  const { g, home } = setup(t);
  fs.writeFileSync(path.join(home, '.nvmrc'), 'v24.9.1\n');
  assert.equal((await g.projects([home]))[0].version, from);
});
