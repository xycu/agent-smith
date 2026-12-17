# Cohort pre-registration (DRAFT, awaiting owner approval)

Draft of 2026-12-17. Nothing has been launched. Phase 2 of `plan.md` (`plan.md:80-86`) and the decision rule in `docs/ADR/ADR-010-run-worktree-step-commits-and-rollback.md:171-181` ("ADR-010") stay binding.

## 1. What `drop: 1` changes

- It lowers the first attempt of `implement`, `implement-segment`, `implement-tdd` and `implement-e2e` by one tier. This happens only in an isolated run with no failed `implement` entry and no simple-change discount, at any rigor (`skills/10x-pipeline/policy.json:51`, `skills/10x-pipeline/scripts/steps.mjs:655-661`).
- The simple-change discount for plans of at most 1 phase and 6 rows (`policy.json:35-38`, `steps.mjs:531-532`), the `minTier` 2 clamp (`policy.json:17`), the tdd/e2e effort floor (`steps.mjs:189`, `skills/10x-pipeline/test/firstattempt.test.mjs:172-183`) and a score up shift (`:269-276`) stop it. Where the baseline gets a down shift, both arms run one tier (`:254-267`).
- A failed cheap attempt is retried two tiers higher. It is neutral only for rigor and budget (ADR-010:66-68 and 90, `skills/10x-pipeline/scripts/state.mjs:947-948`).
- The KPI fixture at lean never triggers it. All 11 `10x-claude` records start implement on `sonnet/medium` (for example `origin/kpi-history:runs/46777912915/1/10x-claude.json:61-72`). At lean that tier can come only from the discount (`policy.json:72`, `skills/10x-pipeline/scripts/preplan.mjs:247`), and the discount blocks the drop (`steps.mjs:659`).
- A plan with 2 or more phases, or 7 or more rows, triggers it. Three phases add an implement tier (`policy.json:28`): baseline `opus/medium`, routed `sonnet/high`. A lean start skips scoring (`preplan.mjs:247-249`); the phases then raise rigor to standard (`state.mjs:942-945`) and tdd stays off (`policy.json:356`).

## 2. Launch path

**Verdict:** a headless `claude -p` run cannot qualify today, and amending the plan's text cannot change that.

- Headless runs record `transcript` evidence, never `verified`. Every KPI record from run 46383332065 on shows this, all on Claude Code 2.1.311 (`tools/live-kpi-run.mjs:15`).
- `compare` marks any transcript coverage as `transcript-usage-scope`. That sets `comparable` to false and leaves `dropPercent` null (`skills/10x-pipeline/scripts/route.mjs:641-648`), and the decision rule needs `dropPercent` (`plan.md:32`).
- `claude-native` evidence needs a launcher binding (`docs/REFERENCE.md:513`). The launcher refuses arguments, starts an interactive session and refuses to start inside Claude Code (`skills/10x-pipeline/scripts/claude-capture.mjs:29,93,204`).

Options:

- **(a)** The plan's interactive launcher, started by the owner from a plain terminal. This needs no amendment.
- **(b)** A separate 10x change that gives `claude-capture.mjs` a headless print mode, followed by this amendment to `plan.md:82` and ADR-010:163:

> For Claude, use the capture launcher `claude-capture.mjs` in one launch mode for qualification and the whole cohort, interactive or headless print mode (`-p`) on the pinned Claude Code build, and require verified `claude-native` evidence. Transcript-scope (`claude-transcript`) figures qualify neither a host nor an arm.

## 3. Candidates

| Source | For | Against |
| --- | --- | --- |
| A. KPI fixture variants | 11 of 11 KPI runs `done`; a one-commit repo leaves churn unmeasured (`policy.json:78`) | toy code; few failures |
| B. agent-smith changes at their base SHA | representative | the tracked override holds an OpenAI ladder (`context/foundation/agent-smith-policy.json:5-7`, `plan.md:84`); hot paths raise rigor (`policy.json:83`); later commits in the clone hold the answers |

**Recommendation: A.** Each base is `fixtures/live-kpi/base/` as one fixed-date commit, without the `origin` remote that `tools/live-kpi-fixture.mjs:64-67` adds. Each `change.md` suggests three phases; goals stay under 25 words and avoid hard keywords (`policy.json:31-32`). Each run should have 8-10 rows and 4-5 steps.

| Order | id | Goal |
| --- | --- | --- |
| 1 | slug-options | Add a slugify options argument with a custom separator and a maxLength that never cuts a word, keeping baseline tests green |
| 2 | slug-ascii | Strip diacritics and drop characters other than letters, digits and separators in slugify, keeping baseline tests green |
| A/A | aa-slug-camel | Split camelCase words in slugify so helloWorld becomes hello-world, keeping baseline tests green |
| 3 | slug-unique | Add a uniqueSlug export that appends -2, -3 and so on when a slug is taken, with tests |
| 4 | slug-cli | Add a command-line script that slugifies each stdin line, with tests and a README section |
| 5 | slug-trim | Collapse repeated dashes, trim edge dashes and treat underscores and dots as separators, with tests |
| R1 | slug-unslug | Add an unslugify export that returns a capitalised phrase, with tests |
| R2 | slug-stopwords | Add an optional stopwords list that slugify removes, with tests |

## 4. Protocol

- **Repositories:** one disposable repo per pair, with no remote. Both worktrees sit at its `baseSha`, on branches `agent-smith/<id>-baseline` and `agent-smith/<id>`.
- **Overrides:** source A has no existing keys to preserve. Each override stays untracked and is listed in `.git/info/exclude`. Objects merge key by key, so `templates` is kept (`state.mjs:42-49`).
  - Baseline and both A/A arms: `{"claudeCapture":{"mode":"telemetry","require":true},"escalation":{"firstAttempt":{"drop":0}}}`
  - Routed arm: `{"claudeCapture":{"mode":"telemetry","require":true},"escalation":{"firstAttempt":{"drop":1}}}`
- **Options:** every arm uses `--rigor lean --provider-mode claude --archive false --pr-comment false --chrome false` and one orchestrator model.
- **Order:** pairs 1, 3, 5 and R1 start with the baseline arm; pairs 2, 4 and R2 start with the routed arm. The A/A pair runs between pairs 2 and 3, with its `-baseline` arm first.
- **Limit:** 17 launches (1 qualification, 12 cohort, 4 reserve), with a cap of $100 API-equivalent.
- **Replacement:** allowed only after an outage, a usage-limit stop, sleep or network loss, or a launcher failure before the first request. Each cause needs a logged line. An interrupted arm resumes in its own root (`plan.md:86`).
- **Stop:** on failed qualification, the limit or the cap, a terminal-guard failure (the outcome is then fixed at `0`, ADR-010:179), or two pairs in a row excluded for evidence.

## 5. Budget

The sample is thin: 11 records of one task, at lean, with one-phase plans, on Claude Code 2.1.311, paid by API key.

| Figure | Min | Median | Max |
| --- | --- | --- | --- |
| Step tokens (9 runs) | 362,256 | 547,733 | 824,881 |
| Session tokens (8) | 1.88M | 2.30M | 3.20M |
| `total_cost_usd` (11) | $0.92 | $1.39 | $2.02 |
| Wall time (11) | 201 s | 253 s | 409 s |

Session figures include step subagents (Opus session tokens equal Opus step tokens in runs 46437043075 and 46777912915). For three-phase runs I assume 2-3x the medians: $2.80-4.20, 8.5-13 minutes and 1.1-1.6M step tokens per run. Seventeen launches then cost $47-71 (worst case $103) and take 2.4-3.7 host hours plus intake. This is an extrapolation, not a measurement.

## 6. Command outline (not executed)

```sh
cd "$EXP/p1/repo"   # fixture base, git init, local identity, one fixed-date commit
test -z "$(git remote)"
git worktree add -b agent-smith/slug-options-baseline "$EXP/p1/baseline" "$BASE"
git worktree add -b agent-smith/slug-options "$EXP/p1/routed" "$BASE"
echo context/foundation/agent-smith-policy.json >> .git/info/exclude
cd "$EXP/p1/baseline" && node "$PLUGIN/skills/10x-pipeline/scripts/claude-capture.mjs"
#   /agent-smith:10x-pipeline slug-options "<goal>" --rigor lean --provider-mode claude --archive false --pr-comment false --chrome false
#   then status and late intake before exit (ADR-010:166)
# (b) only: claude -p --plugin-dir "$PLUGIN" --permission-mode auto --output-format stream-json --verbose "/agent-smith:10x-pipeline ..."
node "$PLUGIN/skills/10x-pipeline/scripts/route.mjs" compare slug-options --chain 10x \
  --baseline "$EXP/p1/baseline" --routed "$EXP/p1/routed" --unpinned > "$EXP/p1/compare.json"
```

## 7. Risks and owner decisions

- **Biggest risk:** today's headless path produces evidence that `compare` never accepts, so it would spend the budget without a single eligible pair.
- One task varied 2.3x in step tokens, and a single A/A pair sets the bar, so an inconclusive result is likely.
- The rule counts raw tokens (`plan.md:124`). A cheaper model can save money without saving tokens.
- Each arm writes its own plan, so one arm can end up with one phase and no drop.
- Claude Code 2.1.345 record shapes have never been observed, and the collector fails closed (`docs/REFERENCE.md:517`).
- The second arm can see the first arm's branch.

| Owner decision | Recommended default |
| --- | --- |
| Launch path | (a); subagents prepare repos and run `compare` |
| Candidate source | A |
| Seeded phases | three |
| Initial rigor | lean |
| Orchestrator model | sonnet/medium |
| Claude Code build | 2.1.345, auto-update off |
| Limit and cap | 17 launches, $100 |
| Stop once the outcome is fixed | yes |
| Usage-limit stop counts as an interruption | yes, with the host message |
