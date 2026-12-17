# Spaced cache path, OpenSpec chain (row 2.7)

Recorded 2026-12-17. Claude Code 2.1.345, host model `claude-fable-5-2` (the session default), OpenSpec CLI 2.0.0. The run was headless (`claude -p --permission-mode auto --output-format stream-json --verbose`), started from a disposable copy of the Live KPI fixture (`copyFixture("openspec")`, then the `openspec config set` and `openspec init --tools claude,codex --profile custom` setup of `measure` with an isolated HOME and XDG paths, then `seedFixture`; change `collapse-dashes`). No `--plugin-dir` was passed. A watcher stopped the session's process group by PID right after the router `init` result with `action: "run"`. Nothing was dispatched.

## Installed plugin

- Plugins root: `CLAUDE_CODE_PLUGIN_CACHE_DIR` was set to a scratch directory named `plug ins` for every `claude` command. With it set, `claude plugin marketplace list` did not list the owner's `agent-smith` directory marketplace; without it, it did. The owner's `~/.claude/settings.json`, `~/.claude/plugins/installed_plugins.json` and `~/.claude/plugins/known_marketplaces.json` had the same SHA-256 before and after.
- Source: GitHub `xycu/agent-smith`, ref `main`, through the scratch marketplace `agent-smith-spaced` described in `command-2.6-spaced-cache-10x.md`. The user settings pin the marketplace name `agent-smith` to the directory source, so `claude plugin marketplace add xycu/agent-smith` was refused. Both marketplace and plugin were added with `--scope local` in this fixture project.
- Plugin `agent-smith@agent-smith-spaced`, version 1.19.0, `gitCommitSha` `077ad837f09c6c1a1da6e25885c1a75e148f1b21` (from the scratch `installed_plugins.json`).
- Install path, which contains the space:

```
/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/plug ins/cache/agent-smith-spaced/agent-smith/1.19.0
```

- The session's `system/init` event listed the plugin as `{"name":"agent-smith","path":"/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/plug ins/cache/agent-smith-spaced/agent-smith/1.19.0","source":"agent-smith@agent-smith-spaced","version":"1.19.0"}`.

## Prompt

```
/agent-smith:openspec-pipeline collapse-dashes "Collapse repeated dashes in slugify and keep baseline tests green" --rigor lean --provider-mode claude --archive false --pr-comment false
```

## Expanded commands (verbatim from the stream)

`prepare-run.mjs`, the shared script reached through the OpenSpec skill directory. The same command ran three times. The first call ran inside the Claude sandbox and failed while it created the worktree. The second call, with the sandbox off, reported the pending setup record. The third call, with the sandbox off, returned `case: "created"`, `copied: true` and `reason: null`:

```
cd "/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/fx-openspec-b/source" && PREPARE_RUN="/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/plug ins/cache/agent-smith-spaced/agent-smith/1.19.0/skills/openspec-pipeline/../10x-pipeline/scripts/prepare-run.mjs" && node "$PREPARE_RUN" collapse-dashes --chain openspec; echo "exit=$?"
```

`route.mjs init`, first call, inside the sandbox. The shared router started from the quoted spaced path with `--chain openspec` and halted on a sandbox write denial, not on the path:

```
RR="/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/fx-openspec-b/source/.claude/worktrees/agent-smith-collapse-dashes"; ROUTER="/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/plug ins/cache/agent-smith-spaced/agent-smith/1.19.0/skills/openspec-pipeline/../10x-pipeline/scripts/route.mjs"; cd "$RR" && node "$ROUTER" init collapse-dashes --chain openspec --goal "Collapse repeated dashes in slugify and keep baseline tests green" --host claude --pr-comment false --provider-mode claude --rigor lean --archive false; echo "exit=$?"
```

Its output: `"action": "halt"`, `"reason": "The start commit of the run was not made: git add failed: fatal: Unable to create '.../fx-openspec-b/source/.git/worktrees/agent-smith-collapse-dashes/index.lock': Operation not permitted. ..."`.

`route.mjs init`, second call, with the sandbox off (`dangerouslyDisableSandbox: true`):

```
export TMPDIR=/tmp/claude-501; RR="/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/fx-openspec-b/source/.claude/worktrees/agent-smith-collapse-dashes"; ROUTER="/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/plug ins/cache/agent-smith-spaced/agent-smith/1.19.0/skills/openspec-pipeline/../10x-pipeline/scripts/route.mjs"; cd "$RR" && node "$ROUTER" init collapse-dashes --chain openspec --goal "Collapse repeated dashes in slugify and keep baseline tests green" --host claude --pr-comment false --provider-mode claude --rigor lean --archive false; echo "exit=$?"
```

## Router output (prompt body trimmed)

```
{
  "action": "run",
  "providerMode": "claude",
  "providersByStep": {
    "os-propose": "claude",
    "os-apply": "claude",
    "os-verify": "claude",
    "os-archive": "claude",
    "os-apply-fix": "claude"
  },
  "change": "collapse-dashes",
  "root": "/private/tmp/claude-501/s/005274047716/scratchpad/spaced-cache.RXWEpw/fx-openspec-b/source/.claude/worktrees/agent-smith-collapse-dashes",
  "chain": "openspec",
  "n": 1,
  "step": "os-apply",
  "agent": "agent-smith:step",
  "provider": "claude",
  "model": "sonnet",
  "effort": "high",
  "reason": "2 of 2 tasks open; tier 3 (base 3)",
  "prompt": "Working di… (trimmed)"
}
```

The first step is `os-apply` because the fixture change already holds its proposal, spec delta and tasks.

Proved: the fixed plugin, installed from GitHub into a real Claude Code cache path that contains a space, started the shared router through `/agent-smith:openspec-pipeline`. Both `prepare-run.mjs` and `route.mjs init` ran from that quoted path with `--chain openspec`, and the router returned `action: "run"` with `chain: "openspec"` and step `os-apply`. Not proved: a run that passes the owner's Claude sandbox without a retry outside it, and an install through a marketplace named `agent-smith` from GitHub (the user settings pin that name to the directory source).
