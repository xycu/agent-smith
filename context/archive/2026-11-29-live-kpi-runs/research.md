---
date: 2026-11-29T22:07:25Z
researcher: Claude (Opus 5.5) for Błażej Ksycki
git_commit: 9e8dcc0d33098a96e9a121f707de66ef00bb19c2
branch: main
repository: xycu/agent-smith
topic: "Scheduled live runs on a tiny fixture project that record speed, token and interactivity KPIs"
tags: [research, ci, live-runs, kpi, fixtures, claude, codex, openspec]
status: partial
last_updated: 2026-11-29
last_updated_by: Claude (Opus 5.5)
last_updated_note: "Owner decided 2026-11-29: CI gets the 10x toolkit skills from a private repository checkout (Open Question 1 resolved)."
---

# Research: Scheduled live KPI runs on a tiny fixture project

**Date**: 2026-11-29T22:07:25Z
**Researcher**: Claude (Opus 5.5) for Błażej Ksycki
**Git Commit**: 9e8dcc0d33098a96e9a121f707de66ef00bb19c2
**Branch**: main
**Repository**: xycu/agent-smith

## Research Question

From [change.md](change.md): can a scheduled GitHub Actions workflow run the whole pipeline unattended on a tiny in-repo fixture project (one base project, a 10x boilerplate and an OpenSpec boilerplate), weekly for the two Claude-only configurations and monthly for all six, and record speed, token, cost and interactivity KPIs to a `kpi-history` branch? What exists, what blocks it, and what the router cannot measure today.

## Summary

- **Claude-hosted headless runs work, but only on a developer machine so far.** The one recorded unattended run, S-12 on 2026-11-21, was `claude -p '/agent-smith:10x-pipeline …'` at standard rigor on this repository. It took 1h58m and 47 turns, cost $7.06 list, and needed no human input. Its per-step tokens were all `missing-identity` (`context/archive/2026-11-17-first-unattended-delivery/evidence/live-proof.md:22`). No run has been made in CI.
- **The runner must be GitHub-hosted.** ADR-020 D4 forbids secrets on the self-hosted TrueNAS runners because the repository is public (`docs/ADR/ADR-020-ci-on-self-hosted-truenas-runners.md:45`). `release.yml` is the precedent for `ubuntu-latest` with a write token.
- **Blocker 1, the 10x toolkit skills.** The 10x chain needs `10x-plan`, `10x-plan-review`, `10x-goal-implement` and `10x-impl-review` (`README.md:92`). They are installed separately and are not in this repository. A CI job must get them from somewhere the owner allows. Owner decided on 2026-11-29: a checkout of a private repository that holds the skills, read with a deploy key or token kept in a GitHub secret.
- **Blocker 2, Codex auth and trust.** The repository never states how Codex authenticates (API key or ChatGPT login), or how a project is trusted without interaction (`docs/REFERENCE.md:34`, `docs/REFERENCE.md:50`). No Codex-hosted or split live run is recorded; live acceptance of all six host/mode combinations is pending (ADR-024:74). This blocks the monthly suite, not the weekly Claude runs.
- **Most of the KPIs can be computed from `run.jsonl` and `meta.json` without router changes.** That covers per-step wall time (`finishedAt - startedAt`), total tokens per step, coverage, retries, rollbacks, skips and outcome. The router does not record these: the input/output/cache split, orchestrator tokens, a run-end time, the kind of halt, owner asks, permission refusals, and halt/resume history. The headless session's own result event (`--output-format stream-json`) covers the whole-session cost and turns, as S-12 shows.
- **The fixture must be small *and* satisfy `prepare-run`.** That means a git repo with an `origin` remote that advertises its default HEAD, not shallow and not behind its remote (`skills/10x-pipeline/scripts/prepare-run.mjs:64-100`). A local bare repo as `origin` is the likely fit. With a non-GitHub remote, `open-pr.mjs` pushes and then skips the PR (`skills/10x-pipeline/scripts/open-pr.mjs:490`). This is unverified end to end.

## Detailed Findings

### 1. Launching a run headless, with the plugin from the checkout

- The S-12 normal-entry command was `claude -p '/agent-smith:10x-pipeline <id> "<goal>" --rigor standard --chrome false --pr-comment false'` (`context/archive/2026-11-17-first-unattended-delivery/evidence/launch.md:117`). The live proof added `--output-format stream-json --verbose` (`evidence/live-proof.md:22`).
- In that run, permission mode `auto` came from host settings, not from a flag (`evidence/live-proof.md:15`). `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=2` was set in `.claude/settings.json` (`evidence/live-proof.md:8`). CI has to set both explicitly.
- Loading from a path: `claude -p --plugin-dir "$PWD"` showed the plugin as `agent-smith@inline` (`context/archive/2026-11-09-openspec-pipeline/evidence/command-5.5-plugin-dir-init.txt:4`). The Claude step runner already launches its children with `--plugin-dir <pluginRoot>` (`skills/10x-pipeline/scripts/run-claude.mjs:313`). README documents only marketplace install (`README.md:26-27`).
- S-12 caveat: `git worktree add` failed inside the sandbox (`.git/worktrees` read-only). The orchestrator disabled the sandbox and ran it by hand (`evidence/live-proof.md:26`). On a CI runner with no OS sandbox this may not occur; unverified.
- Claude auth in CI (`ANTHROPIC_API_KEY`) is mentioned nowhere in the repository. The CLI supports it, but no evidence in this repository shows it.
- Version floors: capture needs 2.1.311 (`skills/10x-pipeline/scripts/usage.mjs:6`); plugin baseline is 2.1.292 and fail-closed hooks 2.1.295 (ADR-024:42).
- Usage capture: `claudeCapture.require` ships `true` (`skills/10x-pipeline/policy.json:118`). A transcript that is conclusively unavailable halts `init` (`docs/REFERENCE.md:508`). Readiness reads `projects/<project>/<session>.jsonl` under `CLAUDE_CONFIG_DIR` or `~/.claude` (`skills/10x-pipeline/scripts/claude-transcript.mjs:64-80`). README records no headless run with verified figures (`README.md:168`). Since S-12, v1.18.1 and #300 fixed two capture faults, so the CI run will show whether coverage now works.
- An unattended run must not pass `--archive`: the archive question needs a native answer and fails closed without one (`docs/REFERENCE.md:72`).

### 2. Codex as host and as step provider

- Codex steps run `codex exec … -m <model> --json -o <final> -` (`skills/10x-pipeline/scripts/run-codex.mjs:369`). A sandbox permission preflight that uses no model runs first (`run-codex.mjs:286-322`).
- `proveCodexToolkit` starts `codex app-server`. It fails if the routed toolkit skill cannot be found from the run root, and it requires `openspec --version` to be exactly `2.0.0` (`skills/10x-pipeline/scripts/runner-toolkit.mjs:6-50`).
- `codexChildEnv` strips only `GH_*` and `GITHUB_*_TOKEN`, so `OPENAI_API_KEY` and `CODEX_HOME` pass through (`skills/10x-pipeline/scripts/codex-startup.mjs:2-4`). The usage floor is Codex 0.169.0 (`skills/10x-pipeline/scripts/codex-usage.mjs:8-9`).
- Codex can be the host: both skills pass `init --host claude|codex` (`docs/REFERENCE.md:9-11`). Loading the plugin on a Codex host means importing an archive and choosing the skill in Codex's picker (`README.md:47`). No headless equivalent is documented.
- Gaps: the auth method, non-interactive project trust (the `.codex/rules` push/gh ban loads only in a trusted project, `docs/REFERENCE.md:50`), and headless plugin loading on a Codex host.

### 3. Toolkit prerequisites per chain

- 10x chain: the four 10x skills listed above (`README.md:92`). S-12 recorded their sha256 values but not where they came from (`evidence/live-proof.md:10`). They are not in this repository.
- OpenSpec chain: `npm i -g @fission-ai/openspec@2.0.0`, the custom profile with propose/apply/verify, `openspec init --tools claude,codex`, and the generated `.agents/skills/` committed (`README.md:70-81`). It is a public npm package, so CI can install it.

### 4. KPIs: what the run records

- Step entries are built at `skills/10x-pipeline/scripts/route.mjs:264-312`. They hold `n`, `step`, `tier`, `provider`, `model`, `effort`, `tierWhy`, `rigor` and `startedAt` (epoch ms, `route.mjs:275`). Intake adds `result`, `usage`, `usageEvidence`, `signals`, `ok` and `finishedAt` (`skills/10x-pipeline/scripts/flow.mjs:688-715`). Other fields: `neutralRetries[]` (`flow.mjs:485`), `rolledBack` (`skills/10x-pipeline/scripts/isolation.mjs:805`), and skip entries (`route.mjs:187-195`).
- `meta.json` (`route.mjs:1164-1188`) has no start time. `meta.outcome = {action, reason}` has no timestamp. It is overwritten on every end and deleted on resume (`route.mjs:235-237`), so only the last outcome survives.
- `status --report` prints JSON. That JSON has `usageCoverage` and totals for tokens, tool uses and `durationMs`, plus a row per step (`route.mjs:762-840`). It also writes `report.md` (`flow.mjs:137-204`). `durationMs` sums reported step figures and is not wall time.
- Tokens: `cleanUsage` keeps only `totalTokens`, `toolUses` and `durationMs` (`skills/10x-pipeline/scripts/usage.mjs:43-50`). The collectors see the token buckets but store only their sum (`skills/10x-pipeline/scripts/codex-usage.mjs:213`, `skills/10x-pipeline/scripts/claude-usage.mjs:401`).
- Cost: a blended estimate only, from `policy.prices.usdPerMillionTokens`, shipped as `null` (`skills/10x-pipeline/policy.json:98`; `skills/10x-pipeline/scripts/state.mjs:308-337`).
- Orchestrator tokens are not counted (`docs/REFERENCE.md:576`). The headless result event reports whole-session cost and turns (S-12: $7.06, 47 turns).
- Interactivity:
  - The router actions are `run`, `halt`, `done`, `archive` and `usage`.
  - A halt carries only free text in `reason`.
  - Owner halts can be found only by text ("needs a human", `route.mjs:154`, `flow.mjs:931`, `skills/openspec-pipeline/scripts/openspec.mjs:179`) or by `signals.needsHuman` (`flow.mjs:569`).
  - Budget and escalation halts are also text only: "Step budget N spent." (`route.mjs:221`) and "failed N times in a row" (`route.mjs:231`).
  - Owner asks made through `AskUserQuestion` are not logged.
  - Permission refusals have no field. They appear at best in `result.note` or as hook denial text in the session stream (S-12 saw four `PreToolUse:Bash` denials, `evidence/live-proof.md:17`).

### 5. Shortest path to done on a tiny fixture

- 10x at lean: `plan`, `plan-review`, `implement`, `impl-review`, done.
  - `score` is skipped below standard (`skills/10x-pipeline/policy.json:192`). `research`, `frame` and `domain-brief` run only at thorough (`docs/REFERENCE.md:293`).
  - `plan-review` is skipped at lean only when churn risk was measured and is cold. A fresh repo with no history runs it (`docs/REFERENCE.md:266`).
  - `manual-verify` runs at lean only when a Manual row is pending (`docs/REFERENCE.md:350`). The fixture's seeded change should therefore have no Manual rows.
  - The lean budget is 12 steps (`maxTotalSteps` 14 with lean `budgetDelta` -2, `skills/10x-pipeline/policy.json:85-90`).
- OpenSpec: with proposal, spec and tasks pre-seeded, `os-propose` is skipped. The run is `os-apply`, `os-verify`, done (`skills/openspec-pipeline/scripts/openspec.mjs:161-190`).
  - The smallest valid change is `proposal.md`, at least one `specs/**/*.md` and a `tasks.md` with at least one task row (`openspec.mjs:53-64`, `openspec.mjs:177`).
  - `openspec/config.yaml` must be committed (ADR-013 D11).
  - `context/changes/<id>` must not exist (`docs/REFERENCE.md:740`).
- The S-12 cost cannot be scaled to the fixture. It ran six steps at standard rigor on this repository. The first fixture run gives the real number.

### 6. Fixture building blocks

- No fixture tree exists on disk. Scratch projects are generated in code:
  - `makeProject` in `skills/10x-pipeline/test/helpers.mjs:63` writes `change.md` and a policy override with `isolation.require: false` and `claudeCapture.require: false` (`helpers.mjs:94-102`).
  - `makeOpenspecProject` in `skills/openspec-pipeline/test/openspec-helpers.mjs:47` writes `config.yaml`, `.openspec.yaml` and the artifacts (`openspec-helpers.mjs:24-63`).
- Copy-to-scratch precedent: `provenance.test.mjs` and `rule-levels.test.mjs` copy the plugin tree (`skills/10x-pipeline/test/README.md:19`, `:25`).
- `prepare-run.mjs` refuses in these cases (`skills/10x-pipeline/scripts/prepare-run.mjs:64-100,174`):
  - several remotes and none named `origin`;
  - a shallow repo;
  - a remote that does not advertise its default HEAD;
  - a checkout behind its remote;
  - a missing change folder.
- Cleanup must use `removeTree` (ADR-016). `no-recursive-delete.test.mjs` scans `.github/`, `tools/` and every `.md`. `removeTree` refuses to delete the cwd, so cleanup must run from outside the scratch directory (`skills/10x-pipeline/scripts/remove-tree.mjs:15-24`).

### 7. CI constraints

- Existing workflows:
  - `ci.yml`: PR and push to `main`; `contents: read`; self-hosted except fork PRs; 15-minute job timeout (`.github/workflows/ci.yml:15-31`).
  - `release.yml`: `workflow_run`; `contents: write`; `ubuntu-latest` (`.github/workflows/release.yml:23-48`).
  - Neither has a `schedule:` trigger, and no workflow uses a model API secret.
- Pins: `tools/workflow-pins.mjs` scans every workflow under `.github/` and requires `owner/repo@<40hex> # vX` (`tools/workflow-pins.mjs:5,15,35-47`). `tools/test/workflow-pins.test.mjs:30-31` runs it in CI.
- `tools/test/ci-runner.test.mjs:35-36` asserts that `release.yml` is not self-hosted. That test reads named files only, so a similar assertion for the new workflow file would follow the same pattern.
- Pushing `kpi-history` without force fits AGENTS.md (push a branch; no force push, no rewriting history). Only the workflow may push: the router never pushes (ADR-010). `GITHUB_TOKEN` pushes start no other workflow, and `ci.yml` push triggers only `main`. Commit lint runs only on PRs, so `chore(kpi): …` bot commits are never linted.
- Budget for the job timeout: S-12 took 1h58m. The fixture run should be far shorter, but `ci.yml`'s 15-minute timeout cannot be copied. GitHub-hosted jobs allow up to 6 hours.

## Code References

- `context/archive/2026-11-17-first-unattended-delivery/evidence/live-proof.md:3-36`: the only unattended live run (setup, cost, duration, caveats).
- `docs/ADR/ADR-020-ci-on-self-hosted-truenas-runners.md:45`: no secrets on self-hosted runners.
- `README.md:92`: the 10x toolkit skills the 10x chain needs.
- `README.md:70-81`: OpenSpec 2.0.0 setup.
- `skills/10x-pipeline/scripts/prepare-run.mjs:64-100`: isolation preconditions the fixture repo must meet.
- `skills/10x-pipeline/scripts/open-pr.mjs:465,490`: no-remote and non-GitHub-remote skips.
- `skills/10x-pipeline/scripts/route.mjs:264-312`, `skills/10x-pipeline/scripts/flow.mjs:688-715`: step entry schema.
- `skills/10x-pipeline/scripts/route.mjs:762-840`: `status` JSON totals.
- `skills/10x-pipeline/scripts/usage.mjs:43-50`: token buckets collapsed to a total.
- `docs/REFERENCE.md:576`: orchestrator tokens not counted.
- `skills/10x-pipeline/scripts/runner-toolkit.mjs:6-50`: Codex toolkit proof, OpenSpec 2.0.0 exact.
- `skills/10x-pipeline/test/helpers.mjs:63-102`, `skills/openspec-pipeline/test/openspec-helpers.mjs:24-63`: minimal project builders.
- `tools/workflow-pins.mjs:5-47`, `tools/test/ci-runner.test.mjs:35-36`: workflow guards.

## Architecture Insights

- KPI extraction fits outside the router: a standalone script under `tools/` (or `skills/10x-pipeline/scripts/`) that reads `run.jsonl`, `meta.json`, `status` JSON and the headless result event. That keeps routing code untouched (AGENTS.md hard rule 1) and follows the precedent of `compare`, which already totals per run (`route.mjs:473-560`).
- The gaps that need router data (token split, run-end time, halt kind, halt history) are separate follow-up changes inside the router. Until then, the session stream can fill some of them: hook denials, `AskUserQuestion` tool calls, and the result event's cost and usage.
- The fixture should be a template tree on disk (base plus two overlays). That gives the template a reviewable source in the repository, unlike the test builders, which generate projects in code.

## Historical Context (from prior changes)

- `context/archive/2026-11-17-first-unattended-delivery/evidence/live-proof.md`: S-12 proved one unattended Claude-only run. That claim is supported. Its per-step token gap (`missing-identity`) predates the v1.18.1 and #300 capture fixes. Whether those fixes close it headless is unverified.
- `context/archive/2026-11-19-ci-self-hosted-runner-exposure/frame.md:26-28`: the owner accepted write-access exposure of TrueNAS runners. Secrets stay off them (ADR-020 D4, still in force).
- `context/archive/2026-11-09-openspec-pipeline/evidence/command-5.5-plugin-dir-init.txt:4`: `--plugin-dir` loads the plugin inline. Only the init event was observed.
- Roadmap S-20 (`context/foundation/roadmap.md:210-222`) needs 18 normal runs across six configurations. FR-017 savings is parked (`context/foundation/roadmap.md:263`). This change gives both a repeatable source of data, but it does not by itself meet S-20's interactive-launch rows.

## Related Research

- `context/changes/claude-usage-descriptor-contract/research.md`, `context/changes/claude-usage-host-version-mismatch/research.md`: Claude per-step capture faults, both merged.

## Open Questions

1. **Resolved 2026-11-29 (owner):** CI checks out the four 10x toolkit skills from a private repository, read with a deploy key or fine-grained token in a GitHub secret. The skills must never be copied into this public repository, its artifacts or the `kpi-history` branch. The plan names the repository, the secret and where the skills are installed (for example `.claude/skills/` of the scratch project).
2. **Owner or experiment:** how does Codex authenticate and trust a project headless (`codex login --with-api-key`, a pre-seeded `CODEX_HOME`)? How is the plugin loaded on a Codex host without the picker? This blocks only the monthly suite.
3. **Experiment:** does a local bare repo as `origin` satisfy `prepare-run` (default HEAD advertised) and leave `open-pr.mjs` with a clean skip that does not halt the run?
4. **Experiment:** with `ANTHROPIC_API_KEY` on `ubuntu-latest`, does `claude -p --plugin-dir` run the loop with explicit permission mode and spawn depth? Do `git worktree add` and per-step capture work there?
5. **Plan decision:** which KPI gaps to fill from the session stream now, and which to leave as router follow-ups (token split, run-end time, halt kind, halt history).
6. **Plan decision:** the spend guard per run: a job timeout, a router step budget, and a `--max-turns` or cost check read from the stream.
