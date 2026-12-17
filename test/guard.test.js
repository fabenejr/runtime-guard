'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { plan, createGuard } = require('..');
const { pending } = require('../lib/windows');
function data() {
  return {
    schedule: { v24: { end: '2030-01-01' } },
    advisories: [],
    releases: ['v26.1.0', 'v24.12.0-beta.0', 'v24.10.0', 'v24.9.2'].map((version) => ({
      version,
      files: ['win-' + process.arch + '-zip'],
      date: '2026-01-01',
      security: true,
      lts: true,
    })),
  };
}
const from = '24.9.1',
  to = '24.10.0';
const opts = { today: '2026-12-17' };
test('minor, patch e exclusão de major e beta', () => {
  assert.equal(plan(from, data(), opts).target, to);
  assert.equal(plan(from, data(), { ...opts, patchOnly: true }).target, '24.9.2');
  assert.equal(plan(to, data(), opts).target, undefined);
});
test('fim de suporte, ausência de LTS e avisos para Windows', () => {
  const d = data();
  assert.equal(plan(from, d, { today: '2031-01-01' }).target, undefined);
  d.releases[2].lts = false;
  assert.equal(plan(from, d, opts).target, undefined);
  d.releases[2].lts = true;
  d.advisories.push({ vulnerable: '24.x', patched: '^24.11.0', affectedEnvironments: ['win32'] });
  assert.equal(plan(from, d, opts).target, undefined);
  d.advisories[0].affectedEnvironments = ['linux'];
  assert.equal(plan(from, d, opts).target, to);
});
test('pacotes fixos, conflitos e argumentos inválidos', () => {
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
test('snapshot, migração e rollback', async (t) => {
  const { g, calls, adapter } = setup(t);
  await assert.rejects(g.update(opts), /snapshot/);
  await g.snapshot();
  await assert.rejects(g.snapshot(), /existente/);
  await g.update(opts);
  assert.deepEqual(calls, ['install', 'verify', 'sync', to]);
  await g.rollback();
  assert.equal(adapter.current(), from);
});
test('falha na verificação evita ativação', async (t) => {
  const { g, adapter } = setup(t);
  await g.snapshot();
  adapter.verify = () => {
    throw Error('hash');
  };
  await assert.rejects(g.update(opts), /hash/);
  assert.equal(adapter.current(), from);
});
test('falha no shim restaura a origem', async (t) => {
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
test('leitura de .nvmrc sem executar o projeto', async (t) => {
  const { g, home } = setup(t);
  fs.writeFileSync(path.join(home, '.nvmrc'), 'v24.9.1\n');
  assert.equal((await g.projects([home]))[0].version, from);
});
