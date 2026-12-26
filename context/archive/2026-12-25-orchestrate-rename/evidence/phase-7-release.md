# Phase 7: rename, release and real runs

Recorded on 2026-12-26.

## Repository and redirect (row 7.1)

The owner renamed the repository to `xycu/10x-orchestrate`. `https://github.com/xycu/agent-smith` answers 301 to the new address. `git ls-remote https://github.com/xycu/agent-smith.git` returns the current `main`, `plugins` and `v2.0.0`. The owner updated a local clone whose remote still has the old address.

## Merges (row 7.2)

| Pull request | Commit on `main` |
| --- | --- |
| [#382](https://github.com/xycu/10x-orchestrate/pull/382), the rename | `31fbc03d` |
| [#385](https://github.com/xycu/10x-orchestrate/pull/385), release 2.0.0 | `be32d135`, tag `v2.0.0` |

The squash commit of #382 lost its `BREAKING CHANGE:` footer. A `BEGIN_COMMIT_OVERRIDE` block in the description of #382 restored the text in the release notes.

## Published build (row 7.3)

Commit `362abfaf` on the branch `plugins` is "build v2.0.0". The catalog and both plugins have version 2.0.0.

## Upgrade of a real installation (row 7.5)

The owner's own setup had version 1.20.0, not the last 1.x release 1.21.1. The upgrade from 1.21.1 was checked in scratch homes only.

- **Claude Code:** the marketplace was a local folder, so the owner had to pull `main` first. Then `claude plugin marketplace update agent-smith` and `claude plugin install openspec-orchestrate@agent-smith`. The settings named `10x-orchestrate@agent-smith` and its files were in the cache, but it had no entry in `installed_plugins.json` until the owner also ran `claude plugin install 10x-orchestrate@agent-smith`.
- **Codex:** the commands of the README, once for each plugin. The configuration names both plugins as enabled. `codex plugin list` did not return within 45 seconds, twice, so it was not used as proof. The cause is not known. No Codex session was started.

All 77 files of `10x-orchestrate` and all 56 of `openspec-orchestrate` equal the published build, on both hosts.

## Bare commands and real runs (rows 7.4 and 7.6)

The owner typed both bare commands in fresh Claude Code 2.1.352 sessions. The transcripts name the skills `10x-orchestrate:10x-orchestrate` and `openspec-orchestrate:openspec-orchestrate`, and the scripts ran from the installed 2.0.0 plugins.

| Chain | Change | Steps | Pull request | Cost at API prices |
| --- | --- | --- | --- | --- |
| 10x | `open-pr-git-timeout` (issue 354) | `plan`, `plan-review`, `implement`, `impl-review`; each passed on the first attempt | [#387](https://github.com/xycu/10x-orchestrate/pull/387) | 2.66 USD |
| OpenSpec | `report-failed-final-commit` (issue 353) | `os-propose`, `os-apply`, `os-verify`; each passed on the first attempt | [#389](https://github.com/xycu/10x-orchestrate/pull/389) | 3.25 USD |

The first CI of #389 failed in `tools/test/old-names.test.mjs`. The run log of an open OpenSpec change holds the paths of the checkout, whose folder is still named `agent-smith`. The test allowed this for `context/changes/` only. Commit `597758b2` in #389 added `openspec/changes/`.

Both runs used Claude only. No real run on a Codex host was done with 2.0.0.
