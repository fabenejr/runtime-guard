'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { get } = require('./windows');

const probes = {
  Python: {
    commands: ['python3', 'python'],
    args: ['-I', '-S', '--version'],
    product: 'python',
    pattern: /^Python (\d+\.\d+\.\d+)\s*$/m,
  },
  Go: {
    commands: ['go'],
    args: ['version'],
    product: 'go',
    pattern: /^go version go(\d+\.\d+(?:\.\d+)?)\s/m,
  },
  Java: {
    commands: ['java'],
    args: ['-version'],
    product: 'eclipse-temurin',
    pattern: /version "(\d+(?:\.\d+){0,3}(?:\+\d+)?)"/,
  },
};
function resolveCommand(commands) {
  const dirs = (process.env.PATH || '')
    .split(path.delimiter)
    .filter(
      (dir) =>
        path.isAbsolute(dir) &&
        path.resolve(dir) !== process.cwd() &&
        !/[\\/]WindowsApps[\\/]?$/i.test(dir),
    );
  for (const command of commands) {
    for (const dir of dirs) {
      const file = path.join(dir, command + (process.platform === 'win32' ? '.exe' : ''));
      try {
        fs.accessSync(file, fs.constants.X_OK);
        if (fs.statSync(file).isFile()) return file;
      } catch {
        continue;
      }
    }
  }
}
function detect(probe) {
  const file = resolveCommand(probe.commands);
  if (!file) return null;
  const env = { ...process.env, GOTOOLCHAIN: 'local', GOENV: 'off' };
  for (const key of Object.keys(env))
    if (/^(?:JAVA_TOOL_OPTIONS|_JAVA_OPTIONS|JDK_JAVA_OPTIONS|GOFLAGS)$/i.test(key))
      delete env[key];
  const r = spawnSync(file, probe.args, {
    env,
    cwd: path.dirname(file),
    timeout: 5000,
    windowsHide: true,
    encoding: 'utf8',
  });
  if (r.status !== 0) throw Error('Falha ao consultar versão');
  return r.stdout + '\n' + r.stderr;
}
function compareVersions(a, b) {
  const parts = (v) => v.split('+')[0].split('.').map(Number);
  const left = parts(a),
    right = parts(b);
  for (let i = 0; i < 4; i++) {
    const delta = (left[i] ?? 0) - (right[i] ?? 0);
    if (delta) return delta;
  }
  return 0;
}
async function inspect(runtime, output, load) {
  const probe = probes[runtime];
  if (output === null) return { runtime, status: 'Ausente no PATH' };
  const version = probe.pattern.exec(output)?.[1];
  if (!version) return { runtime, status: 'Versão não reconhecida' };
  const result = { runtime, version };
  if (runtime === 'Java' && !/Temurin/i.test(output))
    return { ...result, status: 'Fornecedor sem política configurada' };
  const cycle = version
    .split('.')
    .slice(0, runtime === 'Java' ? 1 : 2)
    .join('.');
  const releases = await load(probe.product);
  const line = releases.find((r) => r.name === cycle);
  if (!line) return { ...result, status: 'Ciclo desconhecido' };
  result.end = line.eolFrom;
  if (line.isEol === true) return { ...result, status: 'Fim de suporte' };
  const latest = line.latest?.name;
  if (
    line.isMaintained !== true ||
    !/^\d+(?:\.\d+){0,3}(?:\+\d+)?$/.test(latest) ||
    !(latest === cycle || latest.startsWith(cycle + '.'))
  )
    return { ...result, status: 'Revisão manual' };
  if (compareVersions(latest, version) > 0)
    return { ...result, target: latest, status: 'Atualização disponível' };
  return { ...result, status: 'Sem patch mais recente no índice' };
}
async function runtimes() {
  const load = async (product) =>
    JSON.parse(await get('https://endoflife.date/api/v1/products/' + product + '/')).result
      .releases;
  return Promise.all(
    Object.entries(probes).map(async ([runtime, probe]) => {
      try {
        return await inspect(runtime, detect(probe), load);
      } catch {
        return { runtime, status: 'Consulta indisponível' };
      }
    }),
  );
}
module.exports = { runtimes, inspect };
