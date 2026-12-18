#!/usr/bin/env node
'use strict';
const { createGuard, runtimes } = require('../lib');
const { setTimeout: delay } = require('node:timers/promises');
const { screen, clean } = require('../lib/terminal');
function colorEnabled(args) {
  if (
    args.includes('--no-color') ||
    process.env.NO_COLOR !== undefined ||
    process.env.TERM === 'dumb'
  )
    return false;
  return !!process.stdout.isTTY || (!!process.env.FORCE_COLOR && process.env.FORCE_COLOR !== '0');
}
async function main(args) {
  const view = () =>
    screen({
      color: colorEnabled(args),
      width: process.stdout.columns || 84,
      hasSnapshot: require('node:fs').existsSync(
        require('node:path').join(require('node:os').homedir(), '.node-guard', 'globals.json'),
      ),
    });
  const help = view().help();
  if (args.includes('--help') || args.includes('-h') || args[0] === 'help')
    return console.log(help);
  if (['--version', '-v'].includes(args[0])) return console.log(require('../package.json').version);
  const guard = createGuard();
  const flags = args.filter((a) => a.startsWith('-') && a !== '--no-color');
  const [cmd = 'audit', ...rest] = args.filter((a) => !a.startsWith('-'));
  const options = {
    patchOnly: flags.includes('--patch-only'),
    dryRun: cmd === 'plan' || flags.includes('--dry-run'),
  };
  const json = flags.includes('--json');
  function print(data, command = cmd) {
    console.log(json ? JSON.stringify(data) : view().render(command, data, flags));
  }
  function check(count, ...allowed) {
    if (rest.length > count || flags.some((f) => f !== '--json' && !allowed.includes(f)))
      throw Error('Invalid arguments. Run guard --help for usage.');
  }
  let result;
  switch (cmd) {
    case 'runtimes':
      check(0, '--details');
      result = await runtimes();
      break;
    case 'audit':
    case 'doctor':
      check(0, '--patch-only', '--fail-on-risk', '--details');
      result = await guard[cmd](options);
      break;
    case 'plan':
    case 'update':
      check(0, '--patch-only', '--dry-run');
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
      } else if (rest[0] === 'diff') {
        check(2);
        result = await guard.diff(rest[1]);
      } else if (rest[0] === 'sync') {
        check(2);
        result = await guard.sync(rest[1]);
      } else throw Error('Invalid arguments. Run guard --help for usage.');
      break;
    case 'projects':
      check(Infinity, '--fail-on-risk', '--details');
      result = await guard.projects(rest.length ? rest : ['.']);
      break;
    case 'watch':
      check(0, '--apply', '--patch-only', '--details');
      for (;;) {
        try {
          print(await guard.doctor(options), 'doctor');
          if (flags.includes('--apply')) print(await guard.update(options), 'update');
        } catch (error) {
          console.error('Runtime Guard | ' + clean(error.message));
        }
        await delay(86400000);
      }
    default:
      throw Error('Invalid arguments. Run guard --help for usage.');
  }
  print(result, cmd === 'globals' ? rest[0] : cmd);
  if (flags.includes('--fail-on-risk'))
    process.exitCode = require('../lib/policy').riskExitCode(result);
}
main(process.argv.slice(2)).catch((error) => {
  console.error('Runtime Guard | ' + clean(error.message));
  process.exitCode = 1;
});
