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

---

A Node security release just landed. Which installations missed it? Which projects still pin an older release? Will the next Node switch leave your team without the TypeScript CLI?

Runtime Guard turns those questions into a repeatable workflow that runs on a developer laptop or a CI runner.

| For | What changes |
| --- | --- |
| Developers | Capture the exact versions of global tools, migrate them to the next Node release and switch back if a project breaks. |
| Platform teams | Give developers the same commands across three operating systems. Check project pins before a rollout and export JSON for internal reporting. |
| Security teams | Match Node advisories to the host OS, flag overdue security releases and catch end-of-life runtimes in CI. |

## Run your first audit

Start with Git, Node.js 22 or newer, npm and internet access. This read-only check works without NVM, an account or a background service.

```sh
git clone https://github.com/fabenejr/runtime-guard.git
cd runtime-guard
npm ci --ignore-scripts
node bin/guard.js audit
```

Example output from a workstation with one managed Node installation

```text
Node.js | nvm-windows | * default
* Node.js 24.22.2 | Update available -> 24.24.0
  npm present | typescript@6.0.3
  Pending security releases: v24.24.0, v24.22.3
  Python 3.14.7 | Update available -> 3.14.11
  Go 1.27.4 | Update available -> 1.27.5
  Java | Not found on PATH
```

This machine has missed two Node security releases. Python and Go have newer patches in their current release lines. The audit leaves all installations unchanged.

## Upgrade Node and keep your tools

**1. Capture the tools you rely on.** From the checkout, inspect the default and save its global packages.

```sh
node bin/guard.js doctor
node bin/guard.js globals snapshot
```

Review `~/.node-guard/globals.json`. The snapshot excludes npm, Corepack and Runtime Guard. Use `globals snapshot --force` to refresh an existing list after changing your tools.

> [!WARNING]
> Only migrate trusted public npm packages. A snapshot stores names and exact versions without recording provenance. Internal names could resolve to unrelated public packages. Links and version conflicts block migration.

**2. Choose your update policy.** Preview with `doctor` and apply with `update`. Runtime Guard checks the target for known advisories, installs missing tools and checks their launchers before switching the default.

| Policy | Preview | Apply |
| --- | --- | --- |
| Stable LTS within the current major | `node bin/guard.js doctor` | `node bin/guard.js update` |
| Keep the current minor too | `node bin/guard.js doctor --patch-only` | `node bin/guard.js update --patch-only` |

Patch-only mode can leave security fixes pending. Major upgrades always require a separate decision.

**3. Validate your project.** On macOS and Linux, run `nvm use default` in the current shell. Check `node -v`, exercise your tools and run the project's tests. If your workflow breaks, stop any active monitor and run the following command.

```sh
node bin/guard.js rollback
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
node bin/guard.js projects ../api ../worker --fail-on-risk --json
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
