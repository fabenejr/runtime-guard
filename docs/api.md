# Library API

From a source checkout, run `npm ci --ignore-scripts` and `npm pack --ignore-scripts`. In a separate Node.js 22+ project, install the local archive with `npm install --ignore-scripts /path/to/fabenejr-runtime-guard-0.5.0.tgz`.

```js
const { createGuard, loadData, plan, runtimes } = require('@fabenejr/runtime-guard');

async function inspect() {
  const guard = createGuard();
  const inventory = await guard.audit();
  const decision = plan('24.22.2', await loadData(), { patchOnly: true });
  return { inventory, decision };
}
```

Pass `{ home }` to createGuard to select a private state directory. The following methods are asynchronous.

| Method | Result |
| --- | --- |
| `audit(options)` | Node inventory plus the results of the exported runtimes() function. |
| `doctor(options)` | Node release plans with manager, active default flag and optional npm and globals fields. |
| `projects(paths)` | Plans for exact .nvmrc pins or review notices for aliases. |
| `snapshot({ force })` | The default version, snapshot path and pinned global packages. |
| `diff(version)` | Compare the saved tools with an installed version without making changes. |
| `sync(version)` | The selected installation and the global packages requested. |
| `update(options)` | The previous and next versions on success, or the current release plan when no upgrade applies. |
| `rollback()` | The versions before and after restoration. Requires the last target to remain the default. |

Before the first snapshot, a preview uses the installed tools and returns needsSnapshot when a list must be saved. Pass `{ dryRun: true }` to update to inspect the planned version and tools without changing installations. Use `{ patchOnly: true }` on doctor, audit or update to stay within a minor. The plan function uses the host OS and architecture by default. It returns version, status, issues, security and an optional target. Treat human-readable messages as display values. The CLI implements exit codes separately.

State files live in `~/.node-guard` by default. Avoid concurrent NVM commands. If an interrupted operation leaves guard.lock, confirm there is no active writer before removing that file.
