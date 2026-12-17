#!/usr/bin/env node
'use strict';
const { createGuard, runtimes } = require('../lib');
const { setTimeout: delay } = require('node:timers/promises');
const help = [
  'Runtime Guard | Node.js, Python, Go, Java',
  'guard runtimes                         Inspect Python, Go and Java on PATH',
  'guard doctor [--patch-only] [--json]   Audit Node installations',
  'guard globals snapshot [--force]       Save global tool versions',
  'guard globals sync [X.Y.Z]             Install missing tools',
  'guard update [--patch-only]            Update default Node and migrate global tools',
  'guard rollback                         Restore the previous default',
  'guard projects [folder ...]            Inspect .nvmrc files',
  'guard watch [--apply] [--patch-only]   Check now and every 24 hours until Ctrl+C',
  'Use --json for structured output.',
].join('\n');
function print(data, json) {
  if (json || !Array.isArray(data)) return console.log(JSON.stringify(data, null, json ? 0 : 2));
  for (const item of data) {
    console.log(
      (item.active ? '* ' : '  ') +
        (item.location || item.runtime || '') +
        ' ' +
        (item.version || '') +
        ' | ' +
        item.status +
        ' ' +
        (item.target || ''),
    );
    if (item.globals)
      console.log(
        '  npm ' +
          (item.npm ? 'present' : 'MISSING') +
          ' | ' +
          Object.entries(item.globals)
            .map((p) => p.join('@'))
            .join(', '),
      );
    if (item.security?.length)
      console.log('  Pending security releases: ' + item.security.join(', '));
    for (const i of item.issues || []) console.log('  ' + i.cve + ' (' + i.severity + ')');
  }
}
async function main(args) {
  if (args[0] === '--help' || args[0] === '-h') return console.log(help);
  if (args[0] === '--version') return console.log(require('../package.json').version);
  const guard = createGuard();
  const flags = args.filter((a) => a.startsWith('-'));
  const [cmd = 'doctor', ...rest] = args.filter((a) => !a.startsWith('-'));
  const options = { patchOnly: flags.includes('--patch-only') };
  const json = flags.includes('--json');
  function check(count, ...allowed) {
    if (rest.length > count || flags.some((f) => f !== '--json' && !allowed.includes(f)))
      throw Error(help);
  }
  let result;
  switch (cmd) {
    case 'runtimes':
      check(0);
      result = await runtimes();
      break;
    case 'doctor':
      check(0, '--patch-only');
      result = await guard.doctor(options);
      break;
    case 'update':
      check(0, '--patch-only');
      result = await guard.update(options);
      break;
    case 'rollback':
      check(0);
      result = await guard.rollback();
      break;
    case 'globals':
      if (rest[0] === 'snapshot') {
        check(1, '--force');
        result = await guard.snapshot({ force: flags.includes('--force') });
      } else if (rest[0] === 'sync') {
        check(2);
        result = await guard.sync(rest[1]);
      } else throw Error(help);
      break;
    case 'projects':
      check(Infinity);
      result = await guard.projects(rest.length ? rest : ['.']);
      break;
    case 'watch':
      check(0, '--apply', '--patch-only');
      for (;;) {
        try {
          print(await guard.doctor(options), json);
          if (flags.includes('--apply')) print(await guard.update(options), json);
        } catch (error) {
          console.error(error.message);
        }
        await delay(86400000);
      }
    default:
      throw Error(help);
  }
  print(result, json);
}
main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
