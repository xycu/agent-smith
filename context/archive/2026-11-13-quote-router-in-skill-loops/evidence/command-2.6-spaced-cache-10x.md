# Spaced cache path, 10x chain (row 2.6)

Recorded 2026-12-17. Claude Code 2.1.345, host model `claude-fable-5-2` (the session default). The run was headless (`claude -p --permission-mode auto --output-format stream-json --verbose`), started from a disposable copy of the Live KPI fixture (`copyFixture("10x")` and `seedFixture` from `tools/live-kpi-fixture.mjs`, change `collapse-dashes`). No `--plugin-dir` was passed. A watcher stopped the session's process group after the router `init` result.

## Installed plugin

- Plugins root: `CLAUDE_CODE_PLUGIN_CACHE_DIR` was set to a scratch directory named `plug ins` for every `claude` command. With it set, `claude plugin marketplace list` did not list the owner's `agent-smith` directory marketplace; without it, it did. The owner's `~/.claude/settings.json`, `~/.claude/plugins/installed_plugins.json` and `~/.claude/plugins/known_marketplaces.json` had the same SHA-256 before and after.
- Source: GitHub `xycu/agent-smith`, ref `main`. The user settings pin the marketplace name `agent-smith` to the directory source, so `claude plugin marketplace add xycu/agent-smith` was refused ("its source doesn't match its extraKnownMarketplaces entry in user or managed settings"). The plugin was therefore installed through a scratch marketplace named `agent-smith-spaced`, whose only entry is `{ "name": "agent-smith", "source": { "source": "github", "repo": "xycu/agent-smith", "ref": "main" } }`. Both marketplace and plugin were added with `--scope local` in the fixture project.
- Plugin `agent-smith@agent-smith-spaced`, version 1.19.0, `gitCommitSha` `077ad837f09c6c1a1da6e25885c1a75e148f1b21` (from the scratch `installed_plugins.json`; the same commit as `origin/main` of this repository on that date).
- Install path, which contains the space:

```
/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/plug ins/cache/agent-smith-spaced/agent-smith/1.19.0
```

- The session's `system/init` event listed the plugin as `{"name":"agent-smith","path":"/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/plug ins/cache/agent-smith-spaced/agent-smith/1.19.0","source":"agent-smith@agent-smith-spaced","version":"1.19.0"}`.

## Prompt

```
/agent-smith:10x-pipeline collapse-dashes "Collapse repeated dashes in slugify and keep baseline tests green" --rigor lean --provider-mode claude --archive false --pr-comment false --chrome false
```

## Expanded commands (verbatim from the stream)

`prepare-run.mjs`. The same command ran three times. The first call ran inside the Claude sandbox and failed while it created the worktree. The second call, with the sandbox off, reported the pending setup record. The orchestrator then safely deleted the empty setup branch (`git branch -d`). The third call, with the sandbox off, returned `case: "created"`, `copied: true` and `reason: null`:

```
cd "/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/fx-10x-b/source" && PREPARE_RUN="/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/plug ins/cache/agent-smith-spaced/agent-smith/1.19.0/skills/10x-pipeline/scripts/prepare-run.mjs" && node "$PREPARE_RUN" collapse-dashes; echo "exit=$?"
```

`route.mjs init`, first call, inside the sandbox. The router started from the quoted spaced path and halted on a sandbox write denial, not on the path:

```
cd "/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/fx-10x-b/source/.claude/worktrees/agent-smith-collapse-dashes" && ROUTER="/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/plug ins/cache/agent-smith-spaced/agent-smith/1.19.0/skills/10x-pipeline/scripts/route.mjs" && node "$ROUTER" init collapse-dashes --goal "Collapse repeated dashes in slugify and keep baseline tests green" --host claude --pr-comment false --provider-mode claude --rigor lean --archive false --chrome false; echo "exit=$?"
```

Its output: `"action": "halt"`, `"reason": "The start commit of the run was not made: git add failed: fatal: Unable to create '.../fx-10x-b/source/.git/worktrees/agent-smith-collapse-dashes/index.lock': Operation not permitted. ..."`.

`route.mjs init`, second call, with the sandbox off (`dangerouslyDisableSandbox: true`):

```
export TMPDIR=/tmp/claude-501; cd "/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/fx-10x-b/source/.claude/worktrees/agent-smith-collapse-dashes" && ROUTER="/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/plug ins/cache/agent-smith-spaced/agent-smith/1.19.0/skills/10x-pipeline/scripts/route.mjs" && node "$ROUTER" init collapse-dashes --goal "Collapse repeated dashes in slugify and keep baseline tests green" --host claude --pr-comment false --provider-mode claude --rigor lean --archive false --chrome false; echo "exit=$?"
```

## Router output (prompt body trimmed)

```
{
  "action": "run",
  "providerMode": "claude",
  "change": "collapse-dashes",
  "root": "/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/fx-10x-b/source/.claude/worktrees/agent-smith-collapse-dashes",
  "chain": "10x",
  "n": 1,
  "step": "plan",
  "agent": "agent-smith:step",
  "provider": "claude",
  "model": "sonnet",
  "effort": "medium",
  "reason": "no plan yet (goal: short); tier 2 (base 5, -2 from goal class short, -1 simple change (short goal), floor medium (tier 2))",
  "prompt": "Working di… (trimmed)"
}
```

## Notes

- An earlier attempt in the same scratch root installed the plugin from the owner's directory marketplace. Claude Code copied it into `plug ins/cache/agent-smith/agent-smith/1.19.0`, but the session loaded the plugin from the source directory (the repository checkout), so `CLAUDE_SKILL_DIR` expanded without a space. That attempt does not count as evidence. A `directory` marketplace cannot produce this row.
- The watcher missed the `init` result in this run because the command names the router through `$ROUTER`. The orchestrator ran setup cleanup and dispatched step 1 (`plan`, sonnet). The process group was stopped by PID about one minute later. All writes stayed in the scratch fixture.

Proved: the fixed plugin, installed from GitHub into a real Claude Code cache path that contains a space, started through `/agent-smith:10x-pipeline`. The skill loop ran `prepare-run.mjs` and `route.mjs init` from that quoted path, and the router returned `action: "run"` with step `plan`. Not proved: a run that passes the owner's Claude sandbox without a retry outside it, and an install through a marketplace named `agent-smith` from GitHub (the user settings pin that name to the directory source).
