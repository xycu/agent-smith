# Acceptance of the public names (2026-12-26)

Tools: Claude Code 2.1.352, codex-cli 0.180.0, Node 24, macOS. Every `claude` command ran with its own `CLAUDE_CONFIG_DIR` and every `codex` command with its own `CODEX_HOME` in the session scratchpad. No model was called.

## Routing equals 1.21.1 (row 4.6)

`routing-equality.mjs` in this folder drives the same scripted runs through the router of a source tree and prints step, template, skill, tier, model, effort, reason, agent, provider and phase of every log entry, the outcome, and the merged policy without its prompts.

    node routing-equality.mjs <checkout of v1.21.1> 10x-pipeline openspec-pipeline > old.json
    node routing-equality.mjs <this branch> 10x-orchestrate openspec-orchestrate > new.json
    diff old.json new.json

24 runs: the levels lean, standard and thorough; for 10x the fixtures F-full, F-tdd-pending, F-rej and F-e2e; for OpenSpec a pass, two fix loops, spent fix loops and a failed step. All steps, models, efforts and limits are equal. The only differences are names: the run folder and the command in the text of the OpenSpec halt, `git.coAuthor`, `isolation.branchPrefix` and `isolation.rollback.ref`.

## Tests from the built copies (row 4.3)

`node tools/build-plugins.mjs <folder> --with-tests`, then all shared and skill tests from each copy. `10x-orchestrate`: 2076 tests, 2073 pass, 0 fail, 3 skipped (two need `GH_LIVE=1`, one needs `context/archive/`). `openspec-orchestrate`: 941 tests, 940 pass, 1 fail. The failure was in the test: it started `open-pr.mjs` without `--chain`, and this copy has no 10x chain. After the fix `shared/test/old-runs.test.mjs` passes in both copies.

## Catalogs (row 4.5)

`claude plugin validate` passes for `.claude-plugin/marketplace.json` and for the folder that `tools/build-plugins.mjs` writes. Repeated on the tree of phase 6 with the same result.

## Upgrade in Claude Code (row 4.7)

A local bare repository first held v1.21.1 on `main`, then the tree of this phase, and the build on `plugins`. Git `insteadOf` settings in the environment sent the two GitHub addresses to it, so the real catalog with its real addresses was used.

| Case | Command | Result |
| --- | --- | --- |
| User of 1.21.1 | `claude plugin marketplace update agent-smith` | Exit 0. The settings still name `agent-smith@agent-smith`. |
| The next start of Claude Code | any | The settings name `10x-orchestrate@agent-smith`. The plugin is installed. |
| Second plugin | `claude plugin install openspec-orchestrate@agent-smith` | Works, also right after the update. |
| Fresh user | `claude plugin marketplace add`, then install both as `<name>@10x-orchestrate` | Works. |

In one of two homes `/10x-orchestrate` was not known in the first session after the update and worked from the second session on. The upgrade section therefore tells the user to start Claude Code once more when the command is missing.

The installed files equal the build in all homes.

## Upgrade in Codex (row 4.8)

`codex plugin remove agent-smith@agent-smith`, `codex plugin marketplace remove agent-smith`, `codex plugin marketplace add https://github.com/xycu/10x-orchestrate.git` and `codex plugin add <plugin>@10x-orchestrate` for both plugins: all exit 0. `codex plugin list` shows both as installed and enabled, and the files equal the build.

## Bare commands (row 4.9)

A local HTTP server took the place of the Anthropic API and stored each request. `claude -p "/10x-orchestrate probe"` and `claude -p "/openspec-orchestrate probe"` ran with both plugins, once from `--plugin-dir` and once installed. The stored requests hold `<command-name>/10x-orchestrate:10x-orchestrate</command-name>`, or the OpenSpec one, with the full text of the skill and the argument. The control `/no-such-command-xyz` holds neither. So the client resolves both bare commands. The session was not signed in and no model answered, so this alone did not prove row 4.9.

The owner then approved one paid run. Claude Code 2.1.352 ran signed in, with `claude-haiku-5-5`, `--setting-sources project`, `--strict-mcp-config` and `--plugin-dir` for each of the two built plugins, so no plugin of the user was loaded. The scratch project had no change named `probe`.

| Prompt | What the model ran | Result |
| --- | --- | --- |
| `/10x-orchestrate probe` | `prepare-run.mjs probe`, then `route.mjs verify-archive probe`, both from the built `10x-orchestrate` | Stopped with "Change folder is missing: …/context/changes/probe" and named `/10x-new probe` |
| `/openspec-orchestrate probe` | the same two scripts with `--chain openspec`, both from the built `openspec-orchestrate` | Stopped with "Change folder is missing: …/openspec/changes/probe" |

Both skills started from the bare command and followed their start steps to the planned stop. Setup created no branch and no worktree. Together the two calls cost 0.014 USD. A full run of a chain is row 7.6.

## CI of the pull request (rows 5.3 and 6.3)

[Run 51941493684](https://github.com/xycu/agent-smith/actions/runs/51941493684) on `aa9a4b85`, the last commit that changes more than these records: all 9 jobs passed. The longest job, `Test 10x-orchestrate (3/4)`, took 3 minutes 50 seconds. The title check and the Semgrep scan passed too.
