# Contributing to Runtime Guard

Use English for branch names, commit messages, pull requests, issues, documentation, tests and user-facing messages. Keep personal paths, credentials and private package names out of reports.

## Branches and commits

Start from the latest main. Use a short, lowercase branch name with a type prefix and hyphenated English words, such as `feat/python-support`, `fix/rollback-check` or `docs/windows-setup`.

Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) for commit subjects and pull request titles. Write an imperative description. Choose feat, fix, docs, refactor, test, perf, build, ci, chore, style or revert. A scope is optional. Mark breaking changes with an exclamation point before the colon.

- `feat(cli): show runtime support dates`
- `fix(nvm): restore the previous default after a failed switch`
- `docs: explain the global package snapshot`

The pull request workflow checks branch and title structure. Reviewers check English usage and commit messages. Keep the PR focused and describe the behavior, verification and limitations. Use a conventional subject for the final squash commit.

## Local checks

Run `npm ci --ignore-scripts`, `npm test` and `npm pack --ignore-scripts --dry-run`. Unit tests use offline fixtures and a simulated NVM adapter. CI runs real migrations separately on disposable GitHub-hosted runners. Add a regression test for each fix. For a new runtime, document the source, comparison rules and behavior when a binary or service is unavailable. Keep diagnostics read-only by default.

Follow [SECURITY.md](SECURITY.md) for sensitive reports.

## Merging into main

Open a pull request from a short-lived branch. Keep it up to date with main and resolve every review thread. GitHub requires the naming check, nine Node and OS combinations, and the three migration checks. The test matrix installs the packed CLI outside the checkout. Reference GitHub Actions by full commit SHA.

The repository uses squash merges with the pull request title as the commit subject. GitHub deletes the merged source branch. Direct pushes, force pushes and deletion of main are blocked. The sole maintainer can merge after checks pass without a second reviewer. CODEOWNERS requests maintainer review for contributions from other authors.

Use two spaces, UTF-8 and LF for source files. The repository includes EditorConfig and Prettier settings. Keep CLI suggestions consistent with the commands in the README and test both plain and JSON output.
