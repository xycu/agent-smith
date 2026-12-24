# Live checks before the merge (rows 2.5 and 5.3 to 5.6)

Date: 2026-12-24. Source commit: `32f8755a`. macOS, Claude Code 2.1.352, codex-cli 0.180.0, OpenSpec 2.0.0, Node 24.19.0.

Both plugins came from one local build, `node tools/build-plugins.mjs <scratch>/marketplace`, version 1.19.3. Every run used its own copy of the Live KPI fixture (`tools/live-kpi-fixture.mjs`) with a local bare `origin`, so nothing was published. `<scratch>` stands for the scratch folder of the session.

## CI (2.5)

CI run [51473681103](https://github.com/xycu/agent-smith/actions/runs/51473681103) on `32f8755a` is green. The six entries of the new job took between 1 min 44 s and 4 min 27 s.

| Entry | Duration |
| --- | --- |
| Test 10x-orchestrate (1/4) | 3 min 3 s |
| Test 10x-orchestrate (2/4) | 4 min 20 s |
| Test 10x-orchestrate (3/4) | 4 min 27 s |
| Test 10x-orchestrate (4/4) | 3 min 24 s |
| Test openspec-orchestrate (1/2) | 1 min 44 s |
| Test openspec-orchestrate (2/2) | 1 min 56 s |

## Full runs on Claude Code, one plugin each (5.3 and 5.4)

Each chain ran once with `claude -p --plugin-dir <scratch>/marketplace/plugins/<plugin> --settings <file> --strict-mcp-config --permission-mode auto`. The settings file disabled `agent-smith` and every other plugin of the user for that session. The pipeline flags were `--rigor lean --provider-mode claude --archive false --pr-comment false`, and `--chrome false` for 10x.

The start event of each session lists only the tested plugin besides the plugins built into Claude Code.

| Plugin | Step | Model and effort | Result |
| --- | --- | --- | --- |
| `10x-orchestrate` | `plan` | sonnet/medium | ok |
| `10x-orchestrate` | `plan-review` | sonnet/medium | ok, SOUND |
| `10x-orchestrate` | `implement` | sonnet/medium | ok |
| `10x-orchestrate` | `impl-review` | sonnet/medium | ok, APPROVED |
| `openspec-orchestrate` | `os-apply` | sonnet/high | ok |
| `openspec-orchestrate` | `os-verify` | sonnet/high | ok, PASS WITH WARNINGS |

- Outcomes in `meta.json`: `done`, "impl review APPROVED", and `done`, "OpenSpec verify PASS WITH WARNINGS". The warning says that the fixture has no `design.md`.
- Every step ran as `10x-orchestrate:step` or `openspec-orchestrate:step`. Neither session names an agent or a pipeline command of `agent-smith`.
- In the run worktrees the fixture tests pass (5 of 5 for 10x, 4 of 4 for OpenSpec) and `fixtures/live-kpi/acceptance.mjs` exits 0.
- The step guard refused two commands in the 10x run: a heredoc whose target it could not read as literal, and a command that could discard work.

## First step hosted by Codex, one plugin each (5.5)

The local build was added with `codex plugin marketplace add`. One preview was installed at a time with `codex plugin add`; the first was removed before the second was added. A temporary Codex profile disabled `agent-smith@agent-smith` and allowed writes to the `.git` folders of the two scratch repositories. The skills that Codex showed the model held one pipeline, the one of the tested plugin.

Each run was a `codex exec` session that used the installed skill with `--provider-mode codex --rigor lean` and stopped after `next` accepted step 1.

| Plugin | Step | Model and effort | Result | Step commit |
| --- | --- | --- | --- | --- |
| `10x-orchestrate` | `plan` | sol (gpt-6.2-sol)/medium | ok, verified | `23c2083` |
| `openspec-orchestrate` | `os-apply` | sol (gpt-6.2-sol)/high | ok, verified | `ac6288b` |

`status` shows host `codex`, provider mode `codex` and verified usage for both steps. Neither step completed on the first try. All refusals came before a model was launched, and the router repeated the step as a neutral retry:

- The first 10x session stopped in `prepare-run.mjs`, because the Codex sandbox kept the scratch `.git` read-only. The write permission in the profile fixed that, and a new session started from the beginning.
- In both runs the first dispatch failed the permission check, because macOS refuses a Codex sandbox inside another one. The host then started the runner outside its own sandbox, and the runner applied the sandbox to the step.
- The OpenSpec run needed a second retry. This machine also has OpenSpec 2.4.2 from Homebrew, which the sandbox found first. The host put the folder with 2.0.0 first on `PATH`.

## Headless Claude step with both plugins enabled (5.6)

Both previews were installed from the local marketplace in the project scope of the scratch project, with `agent-smith` disabled there. The step came from `route.mjs init --host codex --provider-mode claude --rigor lean`, and `run-claude.mjs` of the tested plugin launched it.

| Plugin under test | Step | Model and effort | Envelope |
| --- | --- | --- | --- |
| `10x-orchestrate` | `plan` | sonnet/medium | `launched: true`, `completed: true`, status `done` |
| `openspec-orchestrate` | `os-propose` | opus/high | `launched: true`, `completed: true`, status `done` |

- The start event of each session lists both plugins at 1.19.3 and no plugin error. Every hook exited 0.
- The only refused command is the runner's own negative probe, `git push --dry-run`.

A first OpenSpec attempt with `os-apply` was refused before launch: "Claude could not demonstrate the required tool permissions and effective guard decisions." For a step that commits, the runner creates a small Git repository inside the change folder, and the Claude Code sandbox on this machine refused to write its `.git/hooks`. `os-propose` does not commit, so it skips that proof. The change does not touch this code: `shared/scripts/` and both skill `scripts/` folders equal `origin/main`.

## Limits

- No headless Claude step that commits (`implement`, `os-apply`) completed with the Claude Code sandbox on. The sandbox was not switched off to try it.
- On Codex only the first step of each chain ran.
- In the full Claude runs the sandbox kept the shared `.git` folder read-only. The sessions attached the run worktree and ran the router's commits outside the sandbox, and setup finished with `case: reused`, so the source cleanup after `init` was not exercised.
- The temporary installs were removed afterwards. The Claude Code plugin lists and settings and the Codex `config.toml` equal their copies from before the checks.
