# Live refusal with the new reason

2026-12-24, macOS, Claude Code 2.1.352, sandbox on. Scratch project with `commit.gpgsign=true` and an SSH key that the sandbox denies. The runner of this branch ran with the probe of PR 346, step `implement`, sonnet/medium. Paths are shortened.

```text
launched: false, completed: false
Claude could not demonstrate the required tool permissions and effective guard decisions. Not proven: bash. Trusted startup imports can read pending task files before the tool guard handshake. Bash output: Exit code 1 Command failed: git [...] -c commit.gpgsign=true commit --quiet --allow-empty -m chore: initialize permission proof error: No private key found for "<home>/.ssh/<key>"? fatal: failed to write commit object
```

The same case was refused before the change, with only the first and the third sentence.

## Limits

- Linux was not checked live.
- A real accepted preflight was not repeated. The fake CLI covers it with the real hook scripts.
