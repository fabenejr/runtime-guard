'use strict';
const semver = require('semver');
const { get } = require('./common');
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
    throw Error('Invalid release index or security data.');
  return { releases, schedule, advisories };
}
function findings(version, advisories, platform) {
  return advisories
    .filter(
      (a) =>
        (!Array.isArray(a.affectedEnvironments) ||
          a.affectedEnvironments.some((p) => [platform, 'all'].includes(p))) &&
        semver.satisfies(version, a.vulnerable) &&
        !semver.satisfies(version, a.patched),
    )
    .map(({ cve, severity, ref }) => ({ cve, severity, ref }));
}
function plan(
  version,
  { releases, schedule, advisories },
  {
    patchOnly = false,
    platform = process.platform,
    arch = process.arch,
    today = new Date().toLocaleDateString('sv-SE'),
  } = {},
) {
  if (!stable(version)) throw Error('Expected version X.Y.Z');
  const major = 'v' + semver.major(version);
  const end = schedule[major]?.end;
  const result = { version, end, issues: findings(version, advisories, platform), security: [] };
  if (!/^\d{4}-\d\d-\d\d$/.test(end)) return { ...result, status: 'Unknown support schedule' };
  if (end <= today) return { ...result, status: 'End of life' };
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
  if (!latest)
    return { ...result, status: newer.length ? 'Minor update available' : 'No update available' };
  if (!latest.lts || !latest.files.includes(artifact(platform, arch)))
    return { ...result, status: 'Manual review required' };
  const target = latest.version.slice(1);
  const blocked = findings(target, advisories, platform);
  if (blocked.length) return { ...result, status: 'Target has security advisories', blocked };
  return { ...result, target, status: 'Update available' };
}
function riskExitCode(items) {
  if (
    items.some((i) =>
      [
        'Lookup unavailable',
        'Unknown support schedule',
        'Unknown release cycle',
        'Unrecognized version',
        'Alias or range requires manual review',
        'Manual review required',
      ].includes(i.status),
    )
  )
    return 1;
  return items.some((i) => i.issues?.length || i.security?.length || i.status === 'End of life')
    ? 2
    : 0;
}
module.exports = { plan, loadData, stable, artifact, riskExitCode };

function artifact(platform, arch) {
  if (!['x64', 'arm64'].includes(arch)) return null;
  return (
    { win32: 'win-' + arch + '-zip', darwin: 'osx-' + arch + '-tar', linux: 'linux-' + arch }[
      platform
    ] || null
  );
}
