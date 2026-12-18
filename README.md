<div align="center">

# Runtime Guard

**Patch Node.js without rebuilding your developer toolchain.**

Find missed security releases, preview your next Node upgrade and bring your global npm tools along.

[![npm version](https://img.shields.io/npm/v/%40fabenejr%2Fruntime-guard?color=0f766e)](https://www.npmjs.com/package/@fabenejr/runtime-guard)
[![Tests](https://github.com/fabenejr/runtime-guard/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/fabenejr/runtime-guard/actions/workflows/test.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-2563eb)](https://github.com/fabenejr/runtime-guard/blob/main/LICENSE)

**Windows · macOS · Linux** &nbsp; | &nbsp; **Node.js 22+**

[Install](#install-for-daily-use) · [Upgrade Node](#upgrade-node-and-keep-your-tools) · [Platform support](#platform-support) · [CI](#use-in-ci) · [Library API](https://github.com/fabenejr/runtime-guard/blob/main/docs/api.md)

</div>

## Run your first audit

Run this from a trusted directory with Node.js 22+, npm and internet access. No Git checkout, global installation or NVM setup is required.

```sh
npx --yes --ignore-scripts @fabenejr/runtime-guard audit
```

![Terminal audit showing two pending Node security releases, a missing npm installation and available Python and Go patches](https://raw.githubusercontent.com/fabenejr/runtime-guard/v0.5.0/docs/images/audit.png)

In this example, the default Node version has missed two security releases. Another installation is missing npm, and two older versions each match eight advisories. The audit leaves your runtimes unchanged.

**Node.js** gets host-specific advisory checks, release checks and managed upgrades. **Python, Go and Java** get read-only version checks. Coverage depends on the runtime and vendor.

## Install for daily use

The npm package is `@fabenejr/runtime-guard`. Its executable is `guard`.

```sh
npm install --global --ignore-scripts @fabenejr/runtime-guard
guard -v
guard help
```

**Switch Node versions with NVM?** A global install can disappear from PATH after a switch. Use the dedicated directory below instead, or keep using `npx`. Runtime Guard skips itself when migrating global tools.

<details>
<summary>Keep the CLI available across Node switches</summary>

Install outside the version manager. The PATH change lasts for the current session. Add only the PATH line to your shell profile to keep it.

**PowerShell**

```powershell
npm install --ignore-scripts --prefix "$HOME/.runtime-guard" @fabenejr/runtime-guard
$env:Path = "$HOME/.runtime-guard/node_modules/.bin;$env:Path"
guard -v
```

If PowerShell blocks script launchers, use `npm.cmd` and `guard.cmd`.

**Bash or Zsh**

```sh
npm install --ignore-scripts --prefix "$HOME/.runtime-guard" @fabenejr/runtime-guard
export PATH="$HOME/.runtime-guard/node_modules/.bin:$PATH"
guard -v
```

</details>

## Where Runtime Guard fits alongside NVM

NVM manages Node versions. Runtime Guard helps you decide what to update, check which tools will carry over and recover if a project breaks.

| When you need to… | Run |
| --- | --- |
| Check all four runtimes | `guard` |
| See Node advisory IDs, severity and support dates | `guard doctor --details` |
| Check exact `.nvmrc` pins without executing project code | `guard projects ../api ../worker` |
| Preview the next Node release and tool migration | `guard plan` |
| Compare an installed version with your saved tools | `guard globals diff 24.22.0` |
| Restore missing tools on an installed version | `guard globals sync 24.22.0` |
| Restore the previous default | `guard rollback` |

Add `--json` for scripts or `--no-color` for plain text. For one-off use, replace `guard` with `npx --yes --ignore-scripts @fabenejr/runtime-guard`. For example, `npx --yes --ignore-scripts @fabenejr/runtime-guard plan`.

## Upgrade Node and keep your tools

These steps require a [supported version manager](#platform-support). The examples use versions from the screenshots. Substitute versions from your own inventory.

### 1. Preview before you change anything

```sh
guard plan
```

Before the first snapshot, the preview reads the default installation's tools. After you save a snapshot, it uses the pinned list. A preview checks release metadata and tool versions without downloading the Node archive, installing packages or switching the default.

![Upgrade preview from Node 24.22.2 to 24.24.0 showing three pinned tools to install](https://raw.githubusercontent.com/fabenejr/runtime-guard/v0.5.0/docs/images/preview.png)

### 2. Save a working setup

```sh
guard globals snapshot
```

![Saved versions of Neon, TypeScript and TypeScript Language Server](https://raw.githubusercontent.com/fabenejr/runtime-guard/v0.5.0/docs/images/snapshot.png)

Review `~/.node-guard/globals.json` before updating. The snapshot excludes npm, Corepack and Runtime Guard. Refresh it with `guard globals snapshot --force` only after intentional changes.

> **Use trusted public npm packages only.** Snapshots record names and versions without tracking provenance. An internal name could resolve to an unrelated public package. Links and version conflicts block migration.

### 3. Apply the policy you reviewed

| Policy | Preview | Apply |
| --- | --- | --- |
| Stable LTS within the current major | `guard plan` | `guard update` |
| Keep the current minor | `guard plan --patch-only` | `guard update --patch-only` |

`guard plan` is shorthand for `guard update --dry-run`. The real update checks live data again, verifies the runtime and checks tool launchers before switching. Patch-only mode can leave security fixes pending. Major upgrades require a separate decision.

### 4. Test your project and roll back if needed

On macOS and Linux, run `nvm use default` to refresh the current shell. Check `node -v`, run your CLI tools and test the project. To undo the last successful switch, stop any active monitor and run `guard rollback`. On Unix, run `nvm use default` again. Both installations and your project files stay in place.

### Troubleshoot a missing CLI

If `tsc` disappears after switching versions, compare that installation with the snapshot.

```sh
guard globals diff 24.22.0
```

![Read-only comparison showing three missing tools on Node 24.22.0](https://raw.githubusercontent.com/fabenejr/runtime-guard/v0.5.0/docs/images/compare.png)

Use `guard globals sync X.Y.Z` to restore missing tools without switching the default. The command preserves extra packages. If the installation has outstanding security releases, consider upgrading first.

## Platform support

| Environment | What Runtime Guard can do |
| --- | --- |
| Windows | Audit and manage NVM for Windows 2.x in shim mode under `%LOCALAPPDATA%\Author Software\nvm`. |
| macOS | Audit and manage nvm-sh on Intel and Apple Silicon with system tar. |
| Linux | Audit and manage nvm-sh on glibc x64 and ARM64 with system tar. |
| No supported version manager | Audit the running Node version in read-only mode. |
| Python and Go | Check the PATH version, support cycle and patches within the same minor. Read only. |
| Java | Detect the PATH version and compare modern Eclipse Temurin releases. Read only. |

On Unix, Runtime Guard reads `NVM_DIR` or `~/.nvm`. It preserves floating aliases like `lts/*`. To manage the default, pin an installed version with `nvm alias default X.Y.Z`. Existing shells and projects can select a different version from the default.

## Use in CI

Pass project paths relative to your working directory. Each directory must contain a `.nvmrc`. The command reads these files without executing project code.

```sh
guard projects ../api ../worker --fail-on-risk --json
```

| Exit code with `--fail-on-risk` | Meaning |
| --- | --- |
| `0` | No matching risk in evaluated records. An ordinary update alone does not fail the check. |
| `1` | Operational error or incomplete evaluation, such as an unresolved project alias. |
| `2` | A matching Node advisory, pending security release or end-of-life runtime. |

Use `doctor --fail-on-risk` for all managed Node installations, including older versions kept for rollback. Use `audit --fail-on-risk` to include runtime lifecycle checks. Missing optional runtimes and unsupported Java vendors are reported without failing the build. Review JSON for coverage.

## Monitor and export

| Command after `guard` | Purpose |
| --- | --- |
| `audit --json` | Export a combined inventory for local reporting. |
| `runtimes` | Check Python, Go and Java only. |
| `globals sync 24.24.0` | Restore missing tools on an installed version without switching the default. |
| `watch` | Check Node now and every 24 hours while the terminal stays open. |
| `watch --apply` | Allow the monitor to update the Node default. Stop with Ctrl+C. |

## Use as a library

Install locally in your project with `npm install @fabenejr/runtime-guard`. The [API guide](https://github.com/fabenejr/runtime-guard/blob/main/docs/api.md) covers the CommonJS exports, read-only checks and managed updates.

## Trust and limitations

- **Coverage.** Node checks combine the [release index](https://nodejs.org/dist/index.json), [support calendar](https://github.com/nodejs/Release/blob/main/schedule.json) and [Security Working Group advisories](https://github.com/nodejs/security-wg/blob/main/vuln/core/index.json). Advisories can lag behind releases. Python, Go and Temurin checks use [endoflife.date](https://endoflife.date/) for release data. Audit dependencies separately.
- **Privacy.** The CLI compares public data locally. It requests external release metadata and uses npm for tool installation. Review reports before sharing paths or package names. Use trusted executables on PATH.
- **Verification.** Unix installs verify official archive hashes before extraction. Existing Unix binaries are compared with a freshly verified extraction. Windows checks `node.exe` after NVM installs it. SHA-256 checksums come from the same HTTPS origin and do not provide independent signature verification.
- **Migration.** npm lifecycle scripts are disabled. Transitive dependencies may vary and native tools may require manual setup. Test your toolchain before enabling unattended updates. Partial installations can remain after a failure.

[Library API](https://github.com/fabenejr/runtime-guard/blob/main/docs/api.md) · [Contribute](https://github.com/fabenejr/runtime-guard/blob/main/CONTRIBUTING.md) · [Report a bug](https://github.com/fabenejr/runtime-guard/issues/new/choose) · [Disclose a vulnerability privately](https://github.com/fabenejr/runtime-guard/blob/main/SECURITY.md)
