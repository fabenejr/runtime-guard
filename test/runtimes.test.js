'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { inspect } = require('../lib/runtimes');
const source = (name, version) => async () => [
  { name, latest: { name: version }, isMaintained: true, isEol: false },
];
test('compares Python patches numerically', async () => {
  assert.equal(
    (await inspect('Python', 'Python 3.14.7', source('3.14', '3.14.11'))).target,
    '3.14.11',
  );
});
test('avoids Go minor upgrades and downgrades', async () => {
  for (const latest of ['1.28.1', '1.27.3'])
    assert.equal(
      (await inspect('Go', 'go version go1.27.4 windows/amd64', source('1.27', latest))).target,
      undefined,
    );
});
test('checks the Java vendor', async () => {
  const output = 'openjdk version "21.0.8"';
  assert.equal((await inspect('Java', output)).target, undefined);
  assert.equal(
    (await inspect('Java', output + ' Temurin', source('21', '21.0.10+2'))).target,
    '21.0.10+2',
  );
});
test('handles missing runtimes and unsupported versions', async () => {
  assert.equal((await inspect('Java', null)).status, 'Not found on PATH');
  assert.equal(
    (await inspect('Python', 'Python 3.9.1', async () => [{ name: '3.9', isEol: true }])).status,
    'End of life',
  );
});
