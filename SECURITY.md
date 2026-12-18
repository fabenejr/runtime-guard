# Security policy

Report issues against the latest release and include the affected version. Use [private vulnerability reporting](https://github.com/fabenejr/runtime-guard/security/advisories/new) to share the affected version, platform, impact and a minimal reproduction using synthetic data. Keep sensitive details out of public issues.

Node updates are experimental. Unit tests simulate NVM activation. Integration tests also exercise real migrations on disposable Windows, macOS and Linux runners. Test the update path in a disposable environment before enabling unattended changes. Protect the state directory and inspect globals.json before syncing. Snapshots do not track package provenance. Never migrate private packages through the public registry.

Run the CLI as a regular user with trusted executables on PATH. Review reports for private package names and local paths before sharing.
