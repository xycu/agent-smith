# Plan: hooks that start on both hosts

## Decision

Every hook uses the shell form, `node "${CLAUDE_PLUGIN_ROOT}/skills/10x-pipeline/scripts/<script>"`, with no `args`.

- Claude Code runs a hook without `args` through a shell. The quoted placeholder is the documented form for paths with spaces, and it also works where the shell is PowerShell.
- Codex replaces the placeholder in the text and runs the result through a shell.
- `onFailure`, `timeout`, `async` and the matchers do not change, so a guard that cannot start still blocks.

Known limit: Codex replaces the placeholder before the shell reads the line, so a Codex plugin path that contains a backtick, a double quote or a `$` in front of a name does not work. Claude Code leaves the expansion to the shell and has no such limit. The unbraced `$CLAUDE_PLUGIN_ROOT` would close the gap on Codex but break Claude Code in PowerShell.

## Not done, owner decision

An outdated approval still stops every Codex turn after each plugin upgrade. A `.codex-plugin/plugin.json` that declares no hooks removes that, and was tried with success (see the evidence). It costs nothing in protection: the lifecycle and capture hooks serve only Claude Code, and the guard acts only on `agent-smith:step`, an identity Codex does not produce by itself. It is not in this change because it adds a second manifest, which touches the version rule of ADR-008 and the release configuration.

## Progress

### Phase 1: Shell-form hooks

#### Automated

- [x] 1.1 `step-guard.test.mjs` starts every shipped hook the way each host does, from a path with spaces. It fails on the old hooks for Codex and passes on the new ones.
- [x] 1.2 The guard denies `git push` under both invocations, and a missing guard exits nonzero under both.
- [x] 1.3 `claude-capture.test.mjs`, `provenance.test.mjs` and `no-recursive-delete.test.mjs` pass.
- [x] 1.4 Codex 0.179.0 with the fixed plugin installed answers `OK` against a mock model.
- [x] 1.5 Claude Code 2.1.352 denies, allows and fails closed with the fixed plugin.

#### Manual

- [ ] 1.6 After the release, on the affected machine: run `codex plugin marketplace upgrade agent-smith`, then `codex plugin add agent-smith@agent-smith`. Start `codex`, open `/hooks`, review and trust the eight agent-smith hooks. Then run `codex exec "Reply with OK"` and check that it answers `OK` with a nonzero token count.
