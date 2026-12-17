'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { inspect } = require('../lib/runtimes');
const source = (name, version) => async () => [
  { name, latest: { name: version }, isMaintained: true, isEol: false },
];
test('Python compara patches numericamente', async () => {
  assert.equal(
    (await inspect('Python', 'Python 3.14.7', source('3.14', '3.14.11'))).target,
    '3.14.11',
  );
});
test('Go não recomenda outra minor nem downgrade', async () => {
  for (const latest of ['1.28.1', '1.27.3'])
    assert.equal(
      (await inspect('Go', 'go version go1.27.4 windows/amd64', source('1.27', latest))).target,
      undefined,
    );
});
test('Java exige fornecedor compatível', async () => {
  const output = 'openjdk version "21.0.8"';
  assert.equal((await inspect('Java', output)).target, undefined);
  assert.equal(
    (await inspect('Java', output + ' Temurin', source('21', '21.0.10+2'))).target,
    '21.0.10+2',
  );
});
test('runtime ausente e fim de suporte', async () => {
  assert.equal((await inspect('Java', null)).status, 'Ausente no PATH');
  assert.equal(
    (await inspect('Python', 'Python 3.9.1', async () => [{ name: '3.9', isEol: true }])).status,
    'Fim de suporte',
  );
});
