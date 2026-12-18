'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { screen } = require('../lib/terminal');
const { stripVTControlCharacters } = require('node:util');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const rows = [
  {
    runtime: 'Node.js',
    active: true,
    manager: 'nvm-sh',
    version: '24.1.0',
    target: '24.1.1',
    security: ['v24.1.1'],
    status: 'Update available',
    issues: [{ cve: ['CVE-2026-12345'], severity: 'high' }],
  },
];
test('wide and compact reports keep risk information and omit color when disabled', () => {
  const plain = screen().render('audit', rows);
  assert.equal(stripVTControlCharacters(screen({ color: true }).render('audit', rows)), plain);
  assert.match(plain, /1 advisory/);
  assert.match(plain, /guard globals snapshot/);
  const compact = screen({ width: 54, hasSnapshot: true }).render('audit', rows, [
    '--details',
    '--patch-only',
  ]);
  assert.match(compact, /CVE-2026-12345/);
  assert.match(compact, /guard update --dry-run --patch-only/);
  assert.doesNotMatch(compact, /CURRENT/);
});
test('reports remove terminal controls from project inputs', () => {
  const out = screen().render('projects', [{ version: '\x1b[31munsafe\x07\n', status: 'Review' }]);
  assert.doesNotMatch(out, /[\x1b\x07]/);
});
test('conflicts block the suggested sync and dry runs show the policy', () => {
  const tools = [{ name: 'cli', saved: '1.0.0', installed: '2.0.0', state: 'Conflict' }];
  const report = screen().render('diff', { tools, version: '24.1.0', npm: true });
  assert.match(report, /Blocked/);
  assert.doesNotMatch(report, /guard globals sync/);
  assert.match(
    screen().render('update', {
      dryRun: true,
      tools: [],
      from: '24.1.0',
      to: '24.1.1',
      patchOnly: true,
    }),
    /guard update --patch-only/,
  );
});
test('executable supports an explicit plain help page', () => {
  const output = execFileSync(
    process.execPath,
    [join(__dirname, '..', 'bin', 'guard.js'), '--help', '--no-color'],
    { encoding: 'utf8' },
  );
  assert.match(output, /globals diff/);
  assert.doesNotMatch(output, /\x1b/);
});
