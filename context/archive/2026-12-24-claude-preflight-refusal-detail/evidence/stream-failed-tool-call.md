# What the Claude stream delivers for a failed tool call

2026-12-24, macOS, Claude Code 2.1.352, sandbox on. Two real sessions with `--input-format stream-json --output-format stream-json --include-hook-events`.

## Both signals exist

A Bash call that wrote to stdout and stderr and exited with code 3 gave:

- A `PostToolUseFailure` callback, only when the `initialize` request registers that hook. Its `error` field held `Exit code 3\nout-text\nerr-text: no private key`.
- A `user` event with a `tool_result`, `is_error: true`, the `tool_use_id` of the call and the same text as a string in `content`. It needs no registration.

`PostToolUse` did not fire. `run-claude.mjs` registers only `PreToolUse` and `PostToolUse`, so it saw nothing.

A call that a hook denied also gave a `tool_result` with `is_error: true`, for example the `git push --dry-run` trial that the step guard must deny. The trial has to be identified by its `tool_use_id`.

## The signing refusal on `main`

`run-claude.mjs` of `main` with the probe of PR 346, step `implement`, a project with `commit.gpgsign=true`. The envelope had `launched: false` and only the generic reason. The stream held the cause (paths shortened):

```text
Exit code 1
node:internal/errors:985
[...]
Error: Command failed: git [...] commit --quiet --allow-empty -m chore: initialize permission proof
error: No private key found for "<home>/.ssh/<key>"?

fatal: failed to write commit object

    at genericNodeError (node:internal/errors:985:15)
    [8 more stack frames, then the inspected error object]

Node.js v24.19.0
```

The default report of an uncaught error puts the stack after the message. A short tail can therefore hold stack frames instead of the cause.
