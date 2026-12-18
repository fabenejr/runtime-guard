'use strict';
const { relative } = require('node:path');
const { stripVTControlCharacters } = require('node:util');
const clean = (value) =>
  stripVTControlCharacters(String(value)).replace(
    /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,
    '',
  );
function screen({ color = false, width = 80, hasSnapshot = false } = {}) {
  const paint = (code, text) => (color ? '\x1b[' + code + 'm' + text + '\x1b[0m' : text);
  const mint = (t) => paint('1;32', t),
    blue = (t) => paint('1;36', t),
    white = (t) => paint('1;37', t);
  const muted = (t) => paint('90', t),
    amber = (t) => paint('33', t),
    red = (t) => paint('1;31', t);
  const size = Math.max(28, Math.min(86, width - 2));
  const lines = [];
  const out = (s = '') => lines.push(s);
  const rule = () => out(muted('─'.repeat(size)));
  function title(label) {
    out();
    out(paint('30;42', ' RG ') + ' ' + white('Runtime Guard') + muted('  /  ') + blue(label));
    rule();
  }
  function row(fields, accent = white) {
    const [name, a, b, status] = fields.map(clean);
    if (
      size < 74 ||
      name.length > 29 ||
      a.length > 12 ||
      b.length > 12 ||
      status.length > size - 56
    ) {
      out(white(name) + '  ' + accent(status));
      if (a || b) out('  ' + muted(a) + (b ? ' → ' + mint(b) : ''));
    } else out(white(name.padEnd(30)) + muted(a.padEnd(13)) + mint(b.padEnd(13)) + accent(status));
  }
  const heading = (a, b, c, d) => {
    if (size >= 74) out(muted(a.padEnd(30) + b.padEnd(13) + c.padEnd(13) + d));
  };
  const next = (cmd) => out(blue('Next  ') + white(cmd));
  const result = () => lines.join('\n') + '\n';
  function report(items, details, patchOnly) {
    const node = items.find((i) => i.manager);
    if (node) {
      const label =
        node.manager === 'standalone'
          ? 'Standalone · read only'
          : node.manager === 'nvm-sh'
            ? 'nvm-sh'
            : 'NVM for Windows';
      out(blue(label) + muted('  /  ' + (patchOnly ? 'Patch only' : 'Minor + patch')));
      if (node.manager !== 'standalone' && !items.some((i) => i.active))
        out(amber('No exact default pinned.'));
      out();
    }
    heading(items[0]?.location ? 'PROJECT' : 'RUNTIME', 'CURRENT', 'TARGET', 'STATUS');
    for (const i of items) {
      const name = i.location
        ? relative(process.cwd(), i.location) || '.nvmrc'
        : (i.runtime || 'Node.js') + (i.active && i.manager !== 'standalone' ? '  * default' : '');
      const count = i.issues?.length || 0,
        releases = i.security?.length || 0;
      let label = i.status,
        tone = i.target ? blue : muted;
      if (
        [
          'Unknown support schedule',
          'Manual review required',
          'Lookup unavailable',
          'Unrecognized version',
        ].includes(label)
      )
        tone = amber;
      if (label === 'End of life' || i.blocked?.length) tone = red;
      if (i.target && releases) {
        label = releases + ' security release' + (releases === 1 ? '' : 's');
        tone = amber;
      }
      if (count && i.target) {
        label = count + ' advisor' + (count === 1 ? 'y' : 'ies');
        tone = red;
      }
      row([name, i.version || '—', i.target || '', label], tone);
      if (i.npm === false) out('  ' + red('! npm missing'));
      if (details) {
        if (i.globals)
          out(
            '  ' +
              muted('Tools   ') +
              (Object.entries(i.globals)
                .map((p) => clean(p.join('@')))
                .join(', ') || 'none'),
          );
        if (releases) out('  ' + amber('Security releases  ') + clean(i.security.join(', ')));
        for (const issue of [...(i.issues || []), ...(i.blocked || [])])
          out('  ' + red(clean(issue.cve)) + '  ' + clean(issue.severity));
        if (i.end) out('  ' + muted('Support ends  ' + clean(i.end)));
      } else if (count && !i.target) out('  ' + red(count + ' matching advisories'));
    }
    rule();
    const active = items.find((i) => i.active);
    if (active?.security?.length)
      out(amber('Security releases  ') + clean(active.security.join('  ')));
    if (!details && items.some((i) => i.issues?.length || i.blocked?.length))
      out(muted('Use --details for advisory IDs and severity.'));
    if (active?.target && active.manager !== 'standalone' && active.npm !== false)
      next(
        hasSnapshot
          ? 'guard update --dry-run' + (patchOnly ? ' --patch-only' : '')
          : 'guard globals snapshot',
      );
  }
  function tools(data) {
    const blocked = data.tools.some((t) => ['Linked', 'Conflict'].includes(t.state));
    const missing = data.tools.filter((t) => t.state === 'Missing').length;
    if (data.dryRun) {
      out(
        white('Node.js  ') +
          muted(data.from) +
          '  →  ' +
          mint(data.to) +
          '    ' +
          blue(data.patchOnly ? 'PATCH ONLY' : 'MINOR + PATCH'),
      );
      out(
        muted(
          data.fresh
            ? 'Install a new runtime and keep the previous version.'
            : 'Reuse the installed target and keep the previous version.',
        ),
      );
    } else out(white('Node.js ' + data.version) + muted('  /  saved tools vs. installation'));
    out();
    heading('GLOBAL TOOL', data.needsSnapshot ? 'CURRENT' : 'SAVED', 'INSTALLED', 'ACTION');
    for (const t of data.tools) {
      const action = {
        Extra: 'Keep extra',
        Missing: 'Install',
        Ready: 'Keep',
        Conflict: 'Conflict',
        Linked: 'Linked',
      }[t.state];
      row(
        [t.name, t.saved || '—', t.installed || '—', action],
        t.state === 'Missing' ? amber : ['Conflict', 'Linked'].includes(t.state) ? red : mint,
      );
    }
    if (!data.tools.length) out(muted('No global tools.'));
    rule();
    out(blue('Read only') + muted('  /  ' + missing + ' to install  /  no changes made'));
    if (data.npm === false) out(red('Blocked  Target npm is missing.'));
    else if (blocked) out(red('Blocked  Review linked or conflicting packages first.'));
    else if (data.needsSnapshot) {
      out(amber('Preview uses your current tools. Review them before saving.'));
      next('guard globals snapshot');
    } else if (data.dryRun) next('guard update' + (data.patchOnly ? ' --patch-only' : ''));
    else if (missing) next('guard globals sync ' + data.version);
  }
  function render(cmd, data, flags = []) {
    title(
      data.dryRun
        ? 'Upgrade preview'
        : {
            audit: 'Runtime audit',
            doctor: 'Node health',
            projects: 'Project pins',
            runtimes: 'Runtime versions',
            snapshot: 'Snapshot saved',
            sync: 'Global tools verified',
            diff: 'Global tools',
            update: 'Node update',
            plan: 'Upgrade preview',
            rollback: 'Rollback',
          }[cmd] || 'Node health',
    );
    if (Array.isArray(data))
      report(data, flags.includes('--details'), flags.includes('--patch-only'));
    else if (data.tools) tools(data);
    else if (data.globals) {
      out(
        white('Node.js ' + data.version) +
          muted('  /  ' + Object.keys(data.globals).length + ' global tools'),
      );
      for (const [name, v] of Object.entries(data.globals))
        out(mint('  ✓ ') + white(clean(name).padEnd(30)) + blue(clean(v)));
      if (data.path) {
        rule();
        out(muted('Review ~/.node-guard/globals.json before migrating.'));
        next('guard update --dry-run');
      }
    } else if (data.to) {
      out(mint('✓ ' + data.status) + '  ' + data.from + ' → ' + white(data.to));
      if (process.platform !== 'win32') next('nvm use default');
      if (cmd === 'update') out(muted('To restore the previous default, run guard rollback.'));
    } else report([data], true, flags.includes('--patch-only'));
    return result();
  }
  function help() {
    title('Command guide');
    const section = (label, entries) => {
      out(blue(label));
      for (const [cmd, desc] of entries)
        out(
          size < 72
            ? '  ' + white(cmd) + '\n    ' + muted(desc)
            : '  ' + white(cmd.padEnd(34)) + muted(desc),
        );
      out();
    };
    section('INSPECT', [
      ['audit', 'Check all four runtimes (default)'],
      ['plan [--patch-only]', 'Preview an upgrade without changes'],
      ['doctor [--patch-only]', 'Review managed Node releases'],
      ['runtimes', 'Inspect Python, Go and Java'],
      ['projects [folder ...]', 'Check .nvmrc pins'],
    ]);
    section('MIGRATE', [
      ['globals snapshot [--force]', 'Save the default tool versions'],
      ['globals diff [X.Y.Z]', 'Compare saved and installed tools'],
      ['globals sync [X.Y.Z]', 'Install missing tools'],
      ['update [--dry-run] [--patch-only]', 'Preview or apply a Node upgrade'],
      ['rollback', 'Restore the previous default'],
      ['watch [--apply] [--patch-only]', 'Check Node now and every 24 hours'],
    ]);
    out(muted('Use --details for reports, --json for data or --no-color for plain text.'));
    out(muted('CI: add --fail-on-risk to audit, doctor or projects.'));
    return result();
  }
  return { render, help };
}
module.exports = { screen, clean };
