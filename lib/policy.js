'use strict';
const semver = require('semver');
const { get } = require('./windows');
const stable = (v) => typeof v === 'string' && /^\d+\.\d+\.\d+$/.test(v) && !!semver.valid(v);

async function loadData() {
  const [releases, schedule, db] = await Promise.all(
    [
      'https://nodejs.org/dist/index.json',
      'https://raw.githubusercontent.com/nodejs/Release/main/schedule.json',
      'https://raw.githubusercontent.com/nodejs/security-wg/main/vuln/core/index.json',
    ].map(async (url) => JSON.parse(await get(url))),
  );
  const advisories = Object.values(db);
  if (
    !Array.isArray(releases) ||
    !releases.length ||
    !advisories.length ||
    advisories.some((a) => !semver.validRange(a.vulnerable) || !semver.validRange(a.patched))
  )
    throw Error('Índice ou base de segurança inválidos.');
  return { releases, schedule, advisories };
}
function findings(version, advisories) {
  return advisories
    .filter(
      (a) =>
        (!Array.isArray(a.affectedEnvironments) ||
          a.affectedEnvironments.some((p) => ['win32', 'all'].includes(p))) &&
        semver.satisfies(version, a.vulnerable) &&
        !semver.satisfies(version, a.patched),
    )
    .map(({ cve, severity, ref }) => ({ cve, severity, ref }));
}
function plan(
  version,
  { releases, schedule, advisories },
  { patchOnly = false, today = new Date().toLocaleDateString('sv-SE') } = {},
) {
  if (!stable(version)) throw Error('Esperada versão X.Y.Z');
  const major = 'v' + semver.major(version);
  const end = schedule[major]?.end;
  const result = { version, end, issues: findings(version, advisories), security: [] };
  if (!/^\d{4}-\d\d-\d\d$/.test(end)) return { ...result, status: 'Calendário desconhecido' };
  if (end <= today) return { ...result, status: 'Fim de suporte' };
  const newer = releases
    .filter(
      (r) =>
        r.version.startsWith(major + '.') &&
        stable(r.version.slice(1)) &&
        r.date <= today &&
        semver.gt(r.version, version),
    )
    .sort((a, b) => semver.rcompare(a.version, b.version));
  result.security = newer.filter((r) => r.security).map((r) => r.version);
  const latest = newer.find((r) => !patchOnly || semver.minor(r.version) === semver.minor(version));
  if (!latest) return { ...result, status: newer.length ? 'Minor disponível' : 'Sem atualização' };
  if (!latest.lts || !latest.files.includes('win-' + process.arch + '-zip'))
    return { ...result, status: 'Revisão manual' };
  const target = latest.version.slice(1);
  const blocked = findings(target, advisories);
  if (blocked.length) return { ...result, status: 'Destino com avisos', blocked };
  return { ...result, target, status: 'Atualizar' };
}
module.exports = { plan, loadData, stable };
