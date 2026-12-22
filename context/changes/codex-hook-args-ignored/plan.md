# Plan: hooks that start on both hosts

## Decision

Every hook uses the shell form, `node "${CLAUDE_PLUGIN_ROOT}/skills/10x-pipeline/scripts/<script>"`, with no `args`.

- Claude Code runs a hook without `args` through a shell. The quoted placeholder is the documented form for paths with spaces, and it also works where the shell is PowerShell.
- Codex replaces the placeholder in the text and runs the result through a shell.
- `onFailure`, `timeout`, `async` and the matchers do not change, so a guard that cannot start still blocks.

Known limit: Codex replaces the placeholder before the shell reads the line, so a Codex plugin path that contains a backtick, a double quote or a `$` in front of a name does not work. Claude Code leaves the expansion to the shell and has no such limit. The unbraced `$CLAUDE_PLUGIN_ROOT` would close the gap on Codex but break Claude Code in PowerShell.

## Codex manifest

Owner decision, 2026-12-22. `.codex-plugin/plugin.json` declares `"hooks": {}`, so Codex loads the skills and no hooks. Shell form alone would leave the second cause: an outdated approval stops every Codex turn after each upgrade. No protection is lost, because the lifecycle and capture hooks serve only Claude Code and the guard acts only on `agent-smith:step`, an identity Codex does not produce by itself. The manifest carries the version, which release-please and `tools/version-check.mjs` now track (ADR-008, Amendment 4).

## Progress

### Phase 1: Shell-form hooks

#### Automated

- [x] 1.1 `step-guard.test.mjs` starts every shipped hook the way each host does, from a path with spaces. It fails on the old hooks for Codex and passes on the new ones.
- [x] 1.2 The guard denies `git push` under both invocations, and a missing guard exits nonzero under both.
- [x] 1.3 `claude-capture.test.mjs`, `provenance.test.mjs` and `no-recursive-delete.test.mjs` pass.
- [x] 1.4 Codex 0.179.0 with the fixed plugin installed answers `OK` against a mock model.
- [x] 1.5 Claude Code 2.1.352 denies, allows and fails closed with the fixed plugin.

### Phase 2: Codex manifest without hooks

#### Automated

- [x] 2.1 `step-guard.test.mjs` pins the name, `skills` and empty `hooks` of the Codex manifest.
- [x] 2.2 `version-check.test.mjs` covers the fourth version field, the description and the release-please entry.
- [x] 2.3 Codex 0.179.0 with outdated approvals answers `OK` against a mock model, with both skills and no hook loaded.

#### Manual

- [x] 2.4 After the release, on the affected machine: run `codex plugin marketplace upgrade agent-smith`, then `codex plugin add agent-smith@agent-smith`. Run `codex exec "Reply with OK"` and check that it answers `OK` with a nonzero token count. No hook approval is needed. — evidence: evidence/command-2.4-2.5-codex-after-release.md
- [x] 2.5 On the next release PR, check that `.codex-plugin/plugin.json` gets the new version. — evidence: evidence/command-2.4-2.5-codex-after-release.md
