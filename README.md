# Runtime Guard

Check developer runtimes for overdue patches. On Windows, move the default Node.js installation to a newer release while keeping your global tools at their pinned versions.

[MIT license](LICENSE) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

| Runtime | Checks | Changes |
| --- | --- | --- |
| Node.js with NVM for Windows 2.x | Installed versions, support dates, Windows advisories, security releases and global tools | Patch or minor updates, global tool migration and rollback |
| Python and Go | Version on PATH, support status and patches within the same minor | Read only |
| Java | Version on PATH and release comparison for modern Eclipse Temurin | Read only |

## Quick start

Use Node.js 22 or newer and npm. The runtime inventory works independently of NVM.

```sh
git clone https://github.com/fabenejr/runtime-guard.git
cd runtime-guard
npm ci --ignore-scripts
node bin/guard.js runtimes
```

The command runs version probes for trusted binaries on PATH. It prefers python3 over python and skips WindowsApps aliases. It requests product data from [endoflife.date](https://endoflife.date/) and compares versions locally. Java comparisons ignore build-only differences. Check your distribution for patch availability.

## Migrate Node.js on Windows

Use NVM for Windows 2.x in shim mode under `%LOCALAPPDATA%\Author Software\nvm`. The launcher stays in this checkout so it remains available across Node upgrades. From PowerShell, inspect the current installations and capture your tools.

```powershell
.\guard.cmd doctor
.\guard.cmd globals snapshot
.\guard.cmd doctor --patch-only
```

Review `$HOME\.node-guard\globals.json` before running `.\guard.cmd update`. Only migrate trusted public npm packages. A snapshot records exact package names and versions but cannot verify their origin. Private or internal package names could resolve to unrelated packages on the public registry. The snapshot excludes npm, Corepack and Runtime Guard itself.

| Command after `.\guard.cmd` | Behavior |
| --- | --- |
| `doctor [--json]` | Inspect every managed version. The npm check looks for its CLI file. |
| `globals snapshot [--force]` | Capture the default installation's global tools. Use --force to replace a snapshot. |
| `globals sync [X.Y.Z]` | Install missing tools on the selected version or the default. Keep extras and stop on version conflicts. |
| `update [--patch-only]` | Move the default to an eligible stable LTS release within its major. Restricting updates to patches can leave security fixes pending. |
| `rollback` | Restore the previous default if the last successful update is still active. |
| `projects . ../app` | Check exact .nvmrc pins in the supplied directories. Review aliases manually. |
| `watch [--apply] [--patch-only]` | Check Node immediately and every 24 hours while running. Pass --apply to allow changes. Stop with Ctrl+C. |

Stop the monitor before rolling back. Avoid concurrent NVM switches. If a crash leaves a guard.lock file in the state directory, verify that no operation is running before removing it. Restart existing Node processes to pick up a new runtime.

## Library

Run `npm pack --ignore-scripts` in the checkout and install the resulting archive in a separate project with `npm install --ignore-scripts /path/to/fabenejr-runtime-guard-0.2.0.tgz`.

```js
const { createGuard, runtimes, loadData, plan } = require('@fabenejr/runtime-guard');

async function inspect() {
  const tools = await runtimes();
  const report = await createGuard().doctor();
  const decision = plan('24.22.2', await loadData(), { patchOnly: true });
  return { tools, report, decision };
}
```

Pass `{ home }` to createGuard to choose a state directory. Its async methods are doctor(options), snapshot({ force }), sync(version), projects(paths), update(options) and rollback(). Both doctor and update accept patchOnly. The plan function returns version, status, issues, security and an optional target. Display messages may change between releases.

## Security limits

Node checks use the [release index](https://nodejs.org/dist/index.json), [support schedule](https://github.com/nodejs/Release/blob/main/schedule.json) and [Security Working Group advisories](https://github.com/nodejs/security-wg/blob/main/vuln/core/index.json). Advisories can lag behind releases. The checks cover the runtime only. Audit project dependencies and global packages separately.

Updates are experimental. NVM installs the target. Runtime Guard checks node.exe against the official SHA-256 list over HTTPS before running its own verification commands. This check covers only the executable and does not verify an independent signature. Global installation disables lifecycle scripts. Transitive dependencies can vary and some tools may need manual setup. The guard checks launchers and runs TypeScript when present. If activation fails, it attempts to restore the prior default. Partial installations may remain.
