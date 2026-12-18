<div align="center">

# Runtime Guard

**Patch Node.js without rebuilding your developer toolchain.**

Check four runtimes in one command. Bring your pinned npm tools to the next Node release. Keep the previous version ready for rollback.

[![Tests](https://github.com/fabenejr/runtime-guard/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/fabenejr/runtime-guard/actions/workflows/test.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-2563eb)](LICENSE)
![Node.js 22 or newer](https://img.shields.io/badge/Node.js-22%2B-33834c)

**Windows · macOS · Linux**

[First audit](#run-your-first-audit) · [Upgrade Node](#upgrade-node-and-keep-your-tools) · [Use in CI](#use-in-ci) · [Platform support](#platform-support)

</div>

![Runtime Guard audit showing the default Node version, pending security releases, missing npm and other runtime updates](docs/images/audit.png)

The default Node installation above is two security releases behind. Another version is missing npm. Two older installations match eight advisories each. One command shows what needs attention before you switch projects.

## Where Runtime Guard fits alongside NVM

NVM manages Node versions. Runtime Guard adds a repeatable check before and after a switch.

| When you need to… | Run | What you learn |
| --- | --- | --- |
| Start the day | `guard audit` | Which installations missed security releases and which other runtimes have newer patches. |
| Investigate an alert | `guard doctor --details` | Advisory IDs, severity and support dates for each installed Node version. |
| Open an older project | `guard projects ../api ../worker` | Which exact .nvmrc pins need review, without running either project. |
| Find a missing CLI | `guard globals diff 24.22.0` | Which saved tools are missing, linked, already present or at a conflicting version. |
| Plan a rollout | `guard update --dry-run` | Which Node release and exact tool versions the update would install. |
| Recover after a failed project test | `guard rollback` | Restore the previous default while keeping the new installation available for inspection. |

## Run your first audit

With Node.js 22+, npm and Git, run this command from a trusted directory. It downloads the tagged GitHub release into the npm cache and runs a read-only audit. No checkout, global install or NVM setup is required.

```sh
npx --yes --ignore-scripts fabenejr/runtime-guard#v0.5.0 audit
```

The package is distributed through GitHub. The short command uses the GitHub owner and repository. It requires internet access for both the initial download and release metadata.

## Install once for daily use

Install the [release archive](https://github.com/fabenejr/runtime-guard/releases/tag/v0.5.0) into its own directory to keep the CLI available across Node switches. This option works without Git. The commands below add the launcher to PATH for the current session. To keep the shortcut, add only the PATH line to your shell profile.

**PowerShell**

```powershell
npm install --ignore-scripts --prefix "$HOME/.runtime-guard" https://github.com/fabenejr/runtime-guard/releases/download/v0.5.0/fabenejr-runtime-guard-0.5.0.tgz
$env:Path = "$HOME/.runtime-guard/node_modules/.bin;$env:Path"
guard -v
```

**Bash or Zsh**

```sh
npm install --ignore-scripts --prefix "$HOME/.runtime-guard" https://github.com/fabenejr/runtime-guard/releases/download/v0.5.0/fabenejr-runtime-guard-0.5.0.tgz
export PATH="$HOME/.runtime-guard/node_modules/.bin:$PATH"
guard -v
```

If PowerShell blocks npm scripts, use `npm.cmd` and `guard.cmd`. Check `guard -v` for version 0.5.0 before continuing.

| First commands | Result |
| --- | --- |
| `guard` | Audit Node, Python, Go and Java. Same as `guard audit`. |
| `guard plan` | Preview a managed Node update, even before saving tools. |
| `guard plan --patch-only` | Keep the current minor in the preview. |
| `guard help` | Show the command guide. |

A first preview reads the current global tools without saving a snapshot. Review them before allowing a migration. The update still requires a saved list when global tools are present.

<details>
<summary>Run from source instead</summary>

```sh
git clone https://github.com/fabenejr/runtime-guard.git
cd runtime-guard
npm ci --ignore-scripts
node bin/guard.js audit
```

Replace `guard` with `node bin/guard.js` in the examples when running from the checkout.

</details>

Use `--details` for individual advisories, `--no-color` for plain output or `--json` for scripts. Narrow terminals automatically stack long rows. Colors follow your terminal theme.

## Upgrade Node and keep your tools

### 1. Capture a working setup

Run this once on a known-good default with a supported [version manager](#platform-support). Refresh the snapshot after you deliberately change your tools.

```sh
guard globals snapshot
```

![Snapshot of three global tools with exact versions, including TypeScript and its language server](docs/images/snapshot.png)

Review `~/.node-guard/globals.json`. This state directory is separate from the CLI installation. The snapshot excludes npm, Corepack and Runtime Guard. Use `globals snapshot --force` to replace it.

> [!WARNING]
> Only migrate trusted public npm packages. A snapshot stores names and exact versions without recording provenance. Internal names could resolve to unrelated public packages. Links and version conflicts block migration.

### 2. Check why a command went missing

If `tsc` disappears after a switch, compare the affected installation with your snapshot. Replace the example version with one from your inventory.

```sh
guard globals diff 24.22.0
```

![Read-only comparison showing three missing tools on Node 24.22.0](docs/images/compare.png)

The comparison is read-only. To restore missing tools on an installation you intend to keep, use `globals sync X.Y.Z`. This leaves extra packages and the default version in place. If the installation has outstanding security releases, consider upgrading first.

### 3. Preview the upgrade

```sh
guard update --dry-run
```

![Upgrade preview from Node 24.22.2 to 24.24.0 with three pinned tools to install and no changes applied](docs/images/preview.png)

A preview checks the release policy and package lists without downloading the Node archive, installing tools or changing the default. The real update checks live data again, verifies the runtime and checks tool launchers before switching. Review conflicts before proceeding.

| Policy | Preview | Apply |
| --- | --- | --- |
| Stable LTS in this major | `guard update --dry-run` | `guard update` |
| Stay on this minor | `guard update --dry-run --patch-only` | `guard update --patch-only` |

Patch-only mode can leave security fixes pending. Major upgrades always require a separate decision.

### 4. Validate your project

On macOS and Linux, run `nvm use default` in the current shell. Check `node -v`, exercise your tools and run the project's tests. If your workflow breaks, stop any active monitor and run the following command.

```sh
guard rollback
```

On macOS and Linux, run `nvm use default` again. Rollback restores the previous default from the last successful switch. Installed versions and project files stay in place.

**Tested end to end.** Our [integration run](https://github.com/fabenejr/runtime-guard/actions/runs/50151547653) upgraded Node 24.23.0 to 24.24.0, migrated and executed semver 7.8.6, then restored the previous default on Windows, macOS and Linux. The test uses a fixed release decision and real Node binaries.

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

Check specific project pins from the Runtime Guard checkout. Each directory must contain a `.nvmrc`. The command reads these files without executing project code.

```sh
guard projects ../api ../worker --fail-on-risk --json
```

| Exit code with `--fail-on-risk` | Meaning |
| --- | --- |
| `0` | No matching risk in evaluated records. An ordinary update alone does not fail the check. |
| `1` | Operational error or incomplete evaluation, such as an unresolved project alias. |
| `2` | A matching Node advisory, pending security release or end-of-life runtime. |

Use `doctor --fail-on-risk` for all managed Node installations, including older versions kept for rollback. Use `audit --fail-on-risk` to include runtime lifecycle checks. Missing optional runtimes and unsupported Java vendors are reported without failing the build. Review JSON for coverage.

## More workflows

| Command after `node bin/guard.js` | Purpose |
| --- | --- |
| `audit --json` | Export a combined inventory for local reporting. |
| `runtimes` | Check Python, Go and Java only. |
| `globals sync 24.24.0` | Restore missing tools on an installed version without switching the default. |
| `watch` | Check Node now and every 24 hours while the terminal stays open. |
| `watch --apply` | Allow the monitor to update the Node default. Stop with Ctrl+C. |

## Trust and limitations

- **Coverage.** Node checks combine the [release index](https://nodejs.org/dist/index.json), [support calendar](https://github.com/nodejs/Release/blob/main/schedule.json) and [Security Working Group advisories](https://github.com/nodejs/security-wg/blob/main/vuln/core/index.json). Advisories can lag behind releases. Python, Go and Temurin checks use [endoflife.date](https://endoflife.date/) for release data. Audit dependencies separately.
- **Privacy.** The CLI compares public data locally. It requests external release metadata and uses npm for tool installation. Review reports before sharing paths or package names. Use trusted executables on PATH.
- **Verification.** Unix installs verify official archive hashes before extraction. Existing Unix binaries are compared with a freshly verified extraction. Windows checks `node.exe` after NVM installs it. SHA-256 checksums come from the same HTTPS origin and do not provide independent signature verification.
- **Migration.** npm lifecycle scripts are disabled. Transitive dependencies may vary and native tools may require manual setup. Test your toolchain before enabling unattended updates. Partial installations can remain after a failure.

[Library API](docs/api.md) · [Contribute](CONTRIBUTING.md) · [Report a bug](https://github.com/fabenejr/runtime-guard/issues/new) · [Disclose a vulnerability privately](SECURITY.md)
