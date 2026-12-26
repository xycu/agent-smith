# Orchestrate

🚀 **Ship whole changes with AI, not one prompt at a time.**

Two plugins for Claude Code and Codex. `10x-orchestrate` runs the 10xDevs workflow and `openspec-orchestrate` runs the OpenSpec workflow, each end to end through one explicit slash command. Each step runs in its own subagent, with model and effort routing based on earlier results. [10xDevs](https://10xdevs.pl) · [OpenSpec](https://github.com/Fission-AI/OpenSpec)

## ✨ Why you'll love it

- ⚡ **One command, whole chain.** Start it and get on with your day. It comes back done, or with one clear question.
- 🧠 **Smart model routing.** Simple steps run on cheaper tiers, hard steps get more power. Automatically.
- 🧼 **Fresh context every step.** Each step starts clean from the files on disk.
- 🛠️ **Reviews that fix.** Reviews apply clear fixes themselves. You only decide what truly needs you.
- 🛡️ **Safe by design.** Its own git worktree, a commit per step, automatic rollback and retry on failure. The branch ends pushed with a pull request for your review, never merged (ADR-017).
- 🎚️ **Rigor that fits.** `lean`, `standard` or `thorough`, rising with risk: more research, scoring and checks where they pay off.
- 🔍 **Proof for manual checks.** Evidence saved for every Manual row it proves (10xDevs).
- 📊 **A report to share.** Model, tokens and result per step, posted to your PR with `--pr-comment`.
- 📉 **Compare token usage.** Use `compare` to measure a routed run against a baseline. On five small changes, starting `implement` one tier lower cut the cost of the steps after the plan by a median of 30%. The router now does this for the one tier it was measured on. [First-attempt result](docs/ADR/ADR-010-run-worktree-step-commits-and-rollback.md#ab-result)
- ⏯️ **Resume anytime.** Run the same command again and it picks up where it stopped.
- 🔧 **Yours to tune.** Dependency-free Node.js router, every threshold in a policy file.

## 📦 Install

Install one plugin or both. Each one carries its own copy of the router.

On Claude Code:

```
/plugin marketplace add xycu/10x-orchestrate
/plugin install 10x-orchestrate@10x-orchestrate
/plugin install openspec-orchestrate@10x-orchestrate
```

On Codex:

```bash
codex plugin marketplace add xycu/10x-orchestrate
codex plugin add 10x-orchestrate@10x-orchestrate
codex plugin add openspec-orchestrate@10x-orchestrate
```

If you used version 1, read [Upgrading from agent-smith](#upgrading-from-agent-smith) first.

Needs Claude Code 2.1.292 or later: `${CLAUDE_SKILL_DIR}` in skill content needs 2.1.69 and the `effort` parameter of the Agent tool needs 2.1.292.

Claude model aliases follow the installed Claude Code version. Opus 5.6 and Sonnet 5.6 require Claude Code 2.1.354 or later. [Model configuration](https://code.claude.com/docs/en/model-config)

The scoped Bash guard requires Claude Code 2.1.295+ for fail-closed hook handling, enabled plugin hooks and subagent identity fields. New Claude steps use the `step` agent of the plugin by default (`10x-orchestrate:step` or `openspec-orchestrate:step`), and Claude archive steps always use it. The guard covers common direct unsafe commands for that identity, also behind common shell shapes (assignment prefixes, subshells, substitutions, redirects) and simple wrappers such as `env`, `sudo` and `xargs`. A step mapped to another agent type relies on its host permissions and shared safety rules. Older supported hosts retain prompt rules and host permission controls, with runtime guard enforcement unverified. S-12 tracks the first fresh Claude delivery, including the guard. S-18 tracks effective protection across supported hosts. The guard plan identifies the live identity and enforcement checks still open. [S-12 `first-unattended-delivery`](context/foundation/roadmap.md#s-12-first-unattended-plan-based-delivery) · [S-18 `verified-step-protection`](context/foundation/roadmap.md#s-18-effective-step-protection-in-the-supported-environment) · [Guard plan, Manual row 2.6](context/archive/2026-11-13-step-subagent-git-guard/plan.md#progress) · [Step safety and coverage](docs/REFERENCE.md#step-safety-and-pre-publication-acceptance)

Fable compatibility checked 2026-11-14. Fable 5.2 requires Claude Code 2.1.321+. With `ANTHROPIC_DEFAULT_FABLE_MODEL` unset, `fable` resolves to Fable 5 in Claude apps gateway sessions and Fable 5.2 elsewhere. Before opting in, check the version requirement for the resolved model, environment/provider mapping, exposed Agent model alias and effort parameters, and account access. The router performs no version or capability detection. [Model configuration](https://code.claude.com/docs/en/model-config) · [Subagents](https://code.claude.com/docs/en/sub-agents)

### Choose the provider for a run

Both pipelines default to their host’s provider for a fresh run. Add `--provider-mode claude` for Claude throughout, `--provider-mode codex` for OpenAI throughout or `--provider-mode split` to send 10x plan and implement, or OpenSpec propose and ordinary apply, to the other provider. Reviews, repairs and archive stay on the host provider in split mode. Init shows the assignment before launch. Each step shows the actual provider, model and effort.

```text
/10x-orchestrate <change-id> "what you want built" --provider-mode split
/openspec-orchestrate <change-name> "what you want built" --provider-mode=split
```

Omit the flag to resume a run on its original host and mode. Historical mode-less runs retain their recorded ladder-driven semantics.

On Codex, select the installed pipeline skill through the skill picker. Live execution on both hosts remains an acceptance check. To import a Claude plugin archive into OpenAI instead, use the compatibility package. [Compatibility import guide](https://developers.openai.com/plugins/guides/submit-claude-plugin.md)

The shipped Claude policy and Codex preset provide the two default ladders automatically. A single-provider project ladder tunes that provider alone. In a mixed override, each rung tunes its declared provider at its original position. The other provider keeps its shipped rung there. The router validates the effective bounds for each routed role. [Custom ladders and split assignments](docs/REFERENCE.md#codex-and-provider-dispatch)

Both hosts need Node.js 24+ and Git. Each executing provider needs authenticated access, project trust and discovery of the routed toolkit skill from the run worktree. OpenAI uses the Codex CLI 0.169.0 contract and existing configuration, optionally an existing `codex.profile`. The runner grants the run worktree's own gitdir and the shared Git `objects`, `refs` and `logs` (never `hooks` or `config`) to the resolved Codex permissions profile, optionally named with `codex.permissions`. Native Claude uses Agent on Claude Code. On Codex, Claude uses a guarded POSIX Claude Code print session that verifies capabilities before task handoff. This path records elapsed time with unavailable token coverage. Fresh authenticated execution for all six host/mode combinations on each chain remains a Manual check. [Execution, permission limits and recovery](docs/REFERENCE.md#codex-and-provider-dispatch)

Codex loads the plugin's skills but none of its hooks. With plugin 1.19.1 or earlier, Codex 0.173.0 or later can end every turn with zero tokens and no error text; upgrade the plugin. [Plugin hooks on Codex](docs/REFERENCE.md#step-safety-and-pre-publication-acceptance)

Codex token accounting accepts strict CLI releases 0.169.0 or later. Verified totals still require valid records and reconciliation across the complete step tree. [Accounting evidence and qualification](docs/REFERENCE.md#observed-token-accounting)

## 🏁 Quick start

For both chains, choose a change id or name of 1–100 characters using lowercase letters, digits and hyphens, starting with a letter or digit.

### 📐 OpenSpec

1. Create the change: `openspec new change <change-name>` (in a project with `openspec/` committed).
2. Run it:

```
/openspec-orchestrate <change-name> "what you want built"
```

🔁 Propose, apply, verify, with up to two automatic fix loops. A lighter chain: no score, plan review or manual checks.

Use OpenSpec `2.0.0`, Node.js 24+ and `git`. The pipeline needs `openspec-propose`, `openspec-apply-change` and `openspec-verify-change`. The default core profile omits verify. For a new configuration, select the required workflows and tools with the following commands.

```sh
npm install -g @fission-ai/openspec@2.0.0
openspec config set profile custom
openspec config set workflows '["propose","apply","verify"]'
openspec init --tools claude,codex --profile custom
```

Profile commands change global OpenSpec configuration. Before updating an existing selection, inspect `openspec config get profile` and `openspec config get workflows`, then retain every additional workflow you use in the custom array. Scripted fixtures isolate HOME and XDG configuration/data/cache paths.

For an existing project, preserve customized generated instructions in Git and review `openspec update --dry-run` before `openspec update`. Reconcile retained legacy files before removing them individually. Explicit `init --tools claude,codex --profile custom` restores tool selection when all legacy tool files have been removed. Shared skills live in `.agents/skills/`, with relative Claude links in `.claude/skills/`. Commit the shared targets, `.agents/skills/.openspec-target` and Claude links so fresh run worktrees contain them, then confirm skill discovery in a fresh child from the run root. `--archive` also needs the CLI on PATH. [Setup and upgrade details](docs/REFERENCE.md#openspec-200-setup-and-upgrade).

### 🔟 10xDevs

1. Create the change: `/10x-new <change-id>`.
2. Run it:

```
/10x-orchestrate <change-id> "what you want built"
```

🔁 Plan, plan review, implement, implementation review, fix. The report lands in `context/changes/<change-id>/orchestrate/report.md` relative to the run root. Default isolation puts that root in `.claude/worktrees/orchestrate-<change-id>/` on branch `orchestrate/<change-id>`, whose pull request carries the report. A successful 10x archive moves it to `context/archive/<created-date>-<change-id>/orchestrate/report.md` in that worktree.

Needs: the skills `10x-plan`, `10x-plan-review`, `10x-goal-implement` and `10x-impl-review`, Node.js 24+ and `git`.

💡 Each run works in its own worktree and ends with its branch pushed and a pull request open for human review. Branches use `isolation.branchPrefix` plus the change id, with `orchestrate/` as the default. The plugins never merge the PR. A `github.com` remote and `gh` are required. The reference covers configured naming and the `isolation.require: false` opt-out. [Run isolation](docs/REFERENCE.md)

### Claude Code invocation

Start deliberately with `/10x-orchestrate <change-id>` or `/openspec-orchestrate <change-name>`. Both skills set `disable-model-invocation: true` so you control when the side-effecting run starts. Claude Code keeps their descriptions out of model context and disables automatic loading from plain-language requests such as `pipeline this change`. Direct user commands remain available. These invocation controls are Claude Code-specific. [Invocation control](https://code.claude.com/docs/en/skills#control-who-invokes-a-skill)

| Entry point for either pipeline | Documented behavior |
| --- | --- |
| Direct slash command | Loads the selected skill. |
| Plain-language request | Automatic loading is disabled. |
| `claude -p "/10x-orchestrate <change-id>"` or the OpenSpec equivalent | Expands the user-invoked skill command in print mode. |
| `/loop 5m /10x-orchestrate <change-id>` or the OpenSpec equivalent | A scheduled fire delivers the prompt as plain text with automatic skill expansion disabled. |
| Another skill using the Skill tool | Requires the matching slash command as a separate word in the current user message. |

A matching command at the start of the message invokes the skill directly. A separate command word after prose authorizes Claude to call it through the Skill tool for that message. Integrations need that current-message authorization. [Command placement](https://code.claude.com/docs/en/skills#where-you-write-the-skills-name)

These compatibility statements follow Anthropic documentation reviewed on 2026-11-14. Print mode supports user-invoked skill commands and waits for background work subject to an idle ceiling. The reference's immediate-exit prediction is historical and explicitly unverified. The shipped frontmatter passed its content checks. Live observations of both explicit commands and plain-language non-selection remain pending in row 1.6. S-12 tracks the first complete headless Claude delivery and S-20 tracks the supported configurations. [Invocation evidence](context/archive/2026-11-12-skills-disable-model-invocation/evidence/judgment-manual-invocation-retry.md) · [S-12 delivery](context/foundation/roadmap.md#s-12-first-unattended-plan-based-delivery) · [S-20 qualification](context/foundation/roadmap.md#s-20-recorded-support-across-all-agreed-configurations) · [Headless commands](https://code.claude.com/docs/en/headless) · [Background tasks at exit](https://code.claude.com/docs/en/headless#background-tasks-at-exit) · [Scheduled prompts](https://code.claude.com/docs/en/scheduled-tasks#run-a-prompt-repeatedly-with-loop) · [Historical hypothesis](docs/REFERENCE.md)

## 🎛️ Options

| Flag | Effect |
| --- | --- |
| `--archive` | Archive the change when the run is done; asks first when Manual checks are pending or unproved. |
| `--rigor lean\|standard\|thorough` | Start at a rigor level. Default: picked from the goal. |
| `--provider-mode claude\|codex\|split` | Choose the run provider or split planning and implementation across providers. Omit it to use the host provider on a fresh run. |
| `--chrome false` | Keep the manual-check step off the Chrome browser tools. |
| `--pr-comment` | Post the run report to the open pull request. Stored with the run, so a resume keeps it; `--pr-comment false` turns it off. Needs `gh`. See “PR comment (opt-in)” in [the reference](docs/REFERENCE.md) for manual posting and recovery. |

## ⚙️ Configure

Override project-tunable policy keys in one file per chain: `context/foundation/orchestrate-policy.json` for 10x and `openspec/orchestrate-policy.json` for OpenSpec. A run reads only the file of its own chain, so repeat a shared key in both files if you use both chains. The router loads `shared/policy.json`, then `skills/10x-orchestrate/policy.json` and `skills/openspec-orchestrate/policy.json` for installed skills, then the project override. The OpenAI ladder lives in `shared/codex-policy.json`. Both chains use `shared/prompts/advisor.md` and `shared/prompts/worktree.md`. No override reaches `shared/rules/top.md` or the rules under `skills/*/rules/` (ADR-023, `skills/10x-orchestrate/rules/README.md`).

```json
{ "prices": { "usdPerMillionTokens": { "opus": 30, "sonnet": 6, "haiku": 2, "fable": 12 } } }
```

All numbers above are illustrative user-supplied blended rates. Supply current rates for your deployment. Pricing is a separate opt-in, with `prices: null` as the default. The estimate uses `totalTokens * rate / 1e6`, with one rate per model key across providers and efforts and no input/output/cache split. Omit unknown prices, since `0` is a real zero rate. With verified subtree usage the estimate is labelled a routing-rate approximation: child models may differ, and all child usage is priced at the enclosing dispatch rate. Estimates carry no billing or savings guarantee.

Eligible Claude hosts can merge the complete opt-in fable ladder and four selected ceilings into their project override. Arrays replace whole, so preserve unrelated keys deliberately. The shipped rigor floors remain supported. A custom `xhigh` floor skips the high rung and can exceed a lower ceiling, while a custom `max` floor exhausts this extension at xhigh. In split mode, every step assigned to OpenAI must fit its effective ladder. Adjust any shared step ceilings that exceed it. [Opt-in fable ladder](docs/REFERENCE.md#opt-in-fable-ladder)

With a price table missing fable, status gives its step cost as `null`, the report cell is `-` and the summary names `no price for: fable`. Compare adds `cost-incomplete:routed` while preserving the token verdict. All-unpriced status totals are `null`. With prices off, status/report omit costs and compare side costs stay `null`.

Opt-in extras: restricted step agents, advisor prompts, confirmation review rounds. All in the [reference](docs/REFERENCE.md).

### Claude Code subagent depth

This repository permits the orchestrator → step → child layers. Plugin users enable delegation by merging this entry into their project’s `.claude/settings.json`.

```json
{
  "env": {
    "CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH": "2"
  }
}
```

The cap affects every Claude session in that project, including workflows outside the pipeline. Commit the setting before creating run worktrees, then start a fresh Claude session from the intended project root. Use awaited foreground children with the guarded `step` agent of the plugin. A Claude Code 2.1.311 headless probe collected its native child. The interactive attempt hit quota. S-14 carried rows 1.3 and 3.4 into S-20 for final-candidate qualification. [Native observations](context/archive/2026-11-16-nested-step-delegation/evidence/capabilities.md#top-level-native-probes) · [S-14 closeout](context/archive/2026-11-16-nested-step-delegation/evidence/acceptance.md#publication-verification-and-archive-closeout) · [S-20 `supported-host-acceptance`](context/foundation/roadmap.md#s-20-recorded-support-across-all-agreed-configurations) · [Subagent depth](docs/REFERENCE.md)

## Observed token coverage

Both pipelines default to the current Claude Code session transcript. Start ordinary Claude Code and run the pipeline. With the default `claudeCapture.require: true`, native Claude startup requires a readable current-session transcript. A missing or ambiguous session halts before run-state writes. For advisory-only startup, set `{ "claudeCapture": { "require": false } }` in the policy file of the chain. On both chains the router measures a settled native Claude step when `next` consumes its result. The orchestrator supplies the observed Agent ID with `--agent-id` when available. Missing or unfinished evidence records a reason and the pipeline advances. Plain `status` supplies collector input for an eligible late recheck. Native archive usage appears in the final message.

A transcript figure counts distinct assistant messages in the fresh Agent invocation and its attributable children. Requests visible only in telemetry can make the figure an undercount. Status and reports distinguish transcript, verified, unavailable and legacy coverage. A transcript figure on either side of a comparison withholds the savings verdict. For verified request accounting, set `{ "claudeCapture": { "mode": "telemetry" } }` in the same policy file. On macOS or Linux with Node.js 24+, start the launcher from a terminal outside Claude Code in your project root, using your installed plugin’s absolute path.

```bash
node "/absolute/path/to/plugin/shared/scripts/claude-capture.mjs"
```

Run the script with `--versions` as its only argument to print the minimum supported Claude Code release. The launcher creates a private binding, hook file and OTLP file in local temporary storage and refuses conflicting export settings or managed policy. Run the pipeline in that launcher session. To resume after a halt, use the same change id and flags.

For an unattended run, the print mode starts `claude -p` under the same checks and accepts a few flags and one prompt. One live run has verified every step. Check the coverage of your own run before you compare ([print mode](docs/REFERENCE.md#print-mode)).

```bash
node "/absolute/path/to/plugin/shared/scripts/claude-capture.mjs" -p --permission-mode auto "<prompt>" </dev/null
```

Headless Claude on a Codex host records duration only. For OpenAI steps on either host, init checks the Codex CLI version and the collector verifies the invocation's rollout records after execution. [Capture setup, retention, late attachment and rollback](docs/REFERENCE.md#accounting-activation-and-rollback)

Legacy-only comparisons retain their result with a scope warning. A comparison that mixes verified and legacy figures refuses a savings verdict. Provider, model and tier groups describe the enclosing dispatch. Capture accepts Claude Code 2.1.311 or later. The 2.1.311 format rests on documented record shapes and sanitized replay fixtures, not on a retained live capture. An interactive launcher session launches each step in the background, so the collector settles the step from its stop, completion and transcript records and counts the step agent's requests that have no transcript entry. A later release that changes the record shape reports its figures as unavailable instead of wrong. A complete interactive Claude-hosted pipeline with the launcher on Claude Code 2.1.323 ended with verified figures for every step (2026-11-23); no headless run has done so yet. S-20 separately tracks the full host and mode qualification matrix. [Claude capture acceptance](context/archive/2026-11-19-claude-token-figures-default/evidence/acceptance.md) · [Accounting evidence](context/archive/2026-11-18-delegated-token-accounting/evidence/accounting.md#manual-acceptance-outstanding) · [S-20 qualification](context/foundation/roadmap.md#s-20-recorded-support-across-all-agreed-configurations)

## Scheduled live KPI runs

The **Live KPI runs** workflow measures a complete headless pipeline on a disposable slug fixture. Each run starts at lean rigor with the shipped router budget. The Monday 04:17 UTC schedule runs 10x and OpenSpec on Claude. The schedule at 05:43 UTC on the first of the month adds Codex and split routing for both chains. Claude Code hosts every configuration. Codex-only step routing therefore uses both provider credentials.

Before enabling the schedule, complete these steps on the default branch.

1. Provision dedicated Anthropic and OpenAI credentials. Verify an **enforced USD 100 spend stop** on each credential or its isolated billing scope. A budget alert only sends a notification. Leave the workflow disabled if the provider cannot enforce the cap. Store the keys as Actions secrets `ANTHROPIC_API_KEY` and `OPENAI_API_KEY`.
2. Store the private toolkit's `owner/repo` and a fine-grained token with read-only Contents access to that repository alone as Actions secrets `KPI_10X_TOOLKIT_REPOSITORY` and `KPI_10X_TOOLKIT_TOKEN`. The toolkit keeps each skill under `.claude/skills/<name>` for Claude and `.ai/skills/<name>` for Codex. Each 10x job checks out the toolkit's `main`, so a toolkit push reaches the next measurement. Its `main` must provide the four required 10x skill directories under `skills/`, each with its own `SKILL.md` and support files. The launcher installs them in a disposable user home. The public KPI identifies the checked-out commit by its SHA-256 fingerprint.
3. On the **Variables** tab, not Secrets, set the repository variable `KPI_RUNS_ENABLED` to `true`. In **Actions → Live KPI runs → Run workflow**, select the default branch and dispatch `weekly`, then `monthly`. A dispatch can narrow the matrix with `chain` (`both`, `10x` or `openspec`) and `provider_mode` (`cadence`, `all`, `claude`, `codex` or `split`). `cadence` keeps the set of the selected cadence. Tick `dry_run` to check setup at no model cost: each job installs the CLIs, checks out the toolkit, runs the fixture tests and checks that the API key secrets exist, then stops before it launches Claude. It uploads a record with `failureStage: "dry-run"` and writes nothing to `kpi-history`. Schedules always run their full set, never as a dry run. The outer `claude -p` session runs on Sonnet at medium effort, in schedules and by default in a dispatch. A dispatch can change it with `host_model` (`opus` or `sonnet`) and `host_effort` (`low` to `max`); `default` keeps the CLI default. The summary shows the orchestrator and the session's cost by model. A dispatch can also select another branch to measure its plugins before the merge. Such a run executes the code of that branch with the provider key, keeps its records as workflow artifacts and writes nothing to `kpi-history`. To repeat a whole matrix, select **Re-run all jobs**. Each attempt has its own history keys. Each measurement job adds its row to the run's summary page, with the names of any tools the session was denied and the headers of any questions it asked (never their inputs or question text). The history job adds a table of the whole matrix that marks missing or rejected configurations. Both are built from the validated records only. The `codex` and `split` modes run only while the repository variable `KPI_CODEX_ENABLED` is `true`. Otherwise every set measures only `claude`, and a dispatch that asks for `codex` or `split` fails before anything is billed ([issue #314](https://github.com/xycu/10x-orchestrate/issues/314)). Unset the variable to disable future measurements.

On a fresh GitHub-hosted runner the fixture must pass `node --test` before launch. The live change collapses repeated dashes, so the baseline's `slugify("a---b")` changes from `"a---b"` to `"a-b"`. The 150-minute host deadline leaves 30 minutes of job time for settlement and reporting. After settlement, the launcher runs the tests and the independent acceptance example in the linked worktree without provider credentials.

Each configuration uploads one validated `record.json`. Inspect its router outcome, acceptance result, step walls and token coverage together. A partial token subtotal covers only the reported steps. Claude's result-event cost covers its host session. Separately billed Codex step processes and routing-rate estimates have their own scopes. A separate hosted job appends the artifact bytes to `runs/<run-id>/<attempt>/<chain>-<provider-mode>.json` on `kpi-history`. Failed configurations can still supply records. The publisher flags gaps from loss or cancellation and preserves successfully uploaded artifacts when history publication fails. [Hosted KPI decision](docs/ADR/ADR-025-hosted-live-kpi-runs.md)

Each measurement job summary also lists every step with its provider, model, effort, wall time, tokens and token source, and the run's versions, evidence, router outcome, token coverage, costs, retries and interactions.

The repository is public, so raw evidence leaves the runner only encrypted. To keep it, create an RSA keypair once on your own machine and keep the private key there:

```bash
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -out kpi-diagnostics.pem
```

```bash
openssl pkey -in kpi-diagnostics.pem -pubout -out kpi-diagnostics.pub.pem
```

Paste the content of `kpi-diagnostics.pub.pem` into the repository variable `KPI_DIAGNOSTICS_PUBLIC_KEY` (Variables tab; a public key is not a secret). Each measurement then uploads `kpi-diag-<run>-<attempt>-<chain>-<mode>` for 14 days. It holds the command trace with caught errors, the host stream and stderr from a `--debug` launch, the Claude and Codex session transcripts and debug logs, the router run folder, and the fixture's Git log, status and diff. API key values are replaced before encryption. Download the artifact, unzip it and decrypt it into a new folder:

```bash
node tools/live-kpi-diagnostics.mjs decrypt diagnostics.json kpi-diagnostics.pem kpi-diag-out
```

Without the variable, or with a key under 3072 bits, the job summary says so and the measurement runs as before.

## Upgrading from agent-smith

Version 2 replaces the plugin `agent-smith` with `10x-orchestrate` and `openspec-orchestrate`. It does not read the live runs or the policy file of version 1, and it stops with a message when it finds one.

1. Finish or archive your open runs with the last 1.x release. Version 2 stops on them. A run that ended but was not archived also counts as open. Version 2 does not notice two kinds of old runs: one whose branch exists only on the remote, and one with a custom `isolation.branchPrefix` that the new policy file does not repeat and whose worktree is gone.
2. On Claude Code, update the marketplace. It keeps its local name `agent-smith`, and the installed plugin becomes `10x-orchestrate` at the next start of Claude Code. If the new command is missing in that session, start Claude Code once more.

   ```bash
   claude plugin marketplace update agent-smith
   ```

   For the OpenSpec chain, install the second plugin too.

   ```bash
   claude plugin install openspec-orchestrate@agent-smith
   ```

3. On Codex, replace the marketplace and the plugin. In the last command, use the plugin you need, or run it once for each.

   ```bash
   codex plugin remove agent-smith@agent-smith
   codex plugin marketplace remove agent-smith
   codex plugin marketplace add xycu/10x-orchestrate
   codex plugin add 10x-orchestrate@10x-orchestrate
   ```

4. Move the keys of `context/foundation/agent-smith-policy.json` to `context/foundation/orchestrate-policy.json` (10x), `openspec/orchestrate-policy.json` (OpenSpec) or both. Remove the old file and commit the change. In the moved keys, change `@10x-pipeline/…` to `@10x-orchestrate/…`, `@openspec-pipeline/…` to `@openspec-orchestrate/…`, and a custom `isolation.rollback.ref` under `refs/agent-smith/` to one under `refs/orchestrate/`. If `agents.steps` names `agent-smith:step` or `agent-smith:score`, use the agent of the new plugin, for example `10x-orchestrate:step`.
5. In scripts and schedules, replace `/agent-smith:10x-pipeline` with `/10x-orchestrate` and `/agent-smith:openspec-pipeline` with `/openspec-orchestrate`.
6. To finish an old run after the update, check out the tag of the last 1.x release in a separate folder and start Claude Code with it. On Codex, add the marketplace with `--ref <tag>`.

   ```bash
   claude --plugin-dir <checkout>
   ```

Archived runs need no change: `compare` and `verify-archive` still read them. [What version 2 checks](docs/REFERENCE.md#upgrading-from-agent-smith)

## 📚 More

- [`docs/REFERENCE.md`](docs/REFERENCE.md): every rule, threshold and edge case.
- [`docs/ADR/`](docs/ADR/): why it works this way.
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — contributor guide and submission terms.
- [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) — participation standards and conduct reporting.
- [`AGENTS.md`](AGENTS.md) — repository rules and architectural conventions.
- [`SECURITY.md`](SECURITY.md): security policy and private reporting process.
- [Releases](https://github.com/xycu/10x-orchestrate/releases): changelog, [SemVer](https://semver.org) tags `vX.Y.Z`.

## 📄 License

Copyright (c) 2026 Błażej Ksycki. Project-owned code, documentation and other material are licensed under Creative Commons Attribution-NonCommercial-NoDerivatives 4.0 International (CC BY-NC-ND 4.0). You may share unadapted copies for noncommercial purposes with attribution. The license permits producing adaptations for noncommercial purposes, with sharing of adaptations requiring separate permission. Full terms appear in [LICENSE](LICENSE) and the [official license summary](https://creativecommons.org/licenses/by-nc-nd/4.0/).

The additional contribution permission covers noncommercial sharing of project-owned adaptations through forks and pull requests to propose or review contributions to this project. Incoming contribution terms cover the maintainer's revision, incorporation and distribution of future contributions under the project's licensing terms, with contributors retaining ownership. [Contribution permission](CONTRIBUTING.md#contribution-permission) · [Incoming contribution terms](CONTRIBUTING.md#incoming-contribution-terms)

Separately credited third-party material, including bundled OpenSpec skills with MIT notices, retains its own rights and terms. Earlier versions remain governed by the license supplied with them. For permissions beyond CC BY-NC-ND 4.0, contact Błażej Ksycki at [blazej@ksycki.pl](mailto:blazej@ksycki.pl).
