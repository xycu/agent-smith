---
date: 2026-12-25T01:52:48+0100
researcher: Claude Code session, for the repository owner
git_commit: 5794dd0f
branch: claude/sweet-haslett-dec516
repository: xycu/agent-smith
topic: "How the 10xDevs workflow skills and the router integrate, and what to change (issue #326)"
tags: [research, integration, contracts, roadmap, unattended, installation]
status: complete
last_updated: 2026-12-25
last_updated_by: Claude Code session
---

# Research: how the 10xDevs workflow skills and the router integrate

This is the decision document for [issue #326](https://github.com/xycu/agent-smith/issues/326). It changes no code. The proposed decisions are for the owner to accept or change.

## Summary

The chain works: 123 of the 127 archived runs that have a log ended with `done`. The weak points are at its edges: what goes into a run, what the skills assume about a human, and what happens when a file is not in the expected format.

The three changes to do first:

1. **Give the workflow skills a documented unattended mode, starting with `10x-plan`.** One of the nine skills the router calls has such a mode. `10x-plan` says the opposite: stop when no question tool exists. The restore command in `10x-goal-implement`'s break-check is refused by our own hook, and steps worked around it eight times in seven archived changes. Owner: the workflow source repository.
2. **Refuse a supplied plan the router cannot read, and test the file contract against the real skills.** With a reviewed plan whose rows use `*` instead of `-`, the router skips `implement`. No test in this repository compares the router's parsers with real skill templates. Owner: this repository, after #323.
3. **Accept a roadmap item as input and check its prerequisites before the first step.** No router script reads the roadmap, so nothing stops a run whose prerequisite is not merged. Owner: this repository, after #323.

Fourth, and small: let `10x-new` and `10x-plan` name the orchestrator as a next step, once #323 has settled the command name.

## Decision table

"Workflow" means the 10xDevs workflow source repository. Effort: S is up to one phase, M is a normal change, L is several changes. "Now" for this repository means: file it now, implement after stage 3 of [#323](https://github.com/xycu/agent-smith/issues/323).

| # | Finding | Evidence | Proposed change | Owner repository | Benefit | Effort | Breaks a contract | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Eight of the nine called skills have no unattended mode. `10x-plan` tells the agent to stop; the router's generic text tells it to decide | [Group 3](#3-interactive-skills-run-unattended) | A documented unattended mode in the skill. `10x-plan` first, then frame, tdd, e2e, archive and the review triage | Workflow | One clear instruction in place of two that disagree | M | No, additive | **Now** (issue 1) |
| 2 | The break-check restore (`git checkout -- <file>`) is denied by `step-guard.mjs` | Hook test in this research; 8 log entries in 7 changes | The skill restores from a saved copy or by reversing the edit, then checks that the diff is empty | Workflow | Removes an improvised step from a quality gate | S | No | **Now** (issue 1) |
| 3 | A supplied, reviewed plan with no readable Automated row skips `implement`. A supplied plan without `## Progress` is scored and then planned again | Simulations below; `flow.mjs:389-404`, `:468` | Halt at `init`, name the file and the expected row format | xycu/agent-smith | No run ends with a plan and no code; no approved plan is replaced | S | No. It turns a wrong result into a halt | **Now** (issue 2) |
| 4 | The parsers are tested only against fixtures written here | [Contract table](#contract-table) | One contract list plus a check that runs the parsers on the real skill templates | xycu/agent-smith | A format change shows up before a paid run | M | No | **Now** (issue 2) |
| 5 | The router reads no roadmap. A person copies outcome, sources and order by hand | Trace A; `chain.mjs:39-42` | Accept a roadmap Change ID, create the change through `/10x-new`, halt on unfinished prerequisites | xycu/agent-smith | Fewer manual steps; no start before the needed work is merged | M | No. A change without a roadmap item runs as before | **Now** (issue 3) |
| 6 | No skill mentions the orchestrator | Search of the 36 installed skills | Add one line to the next-step messages of `10x-new` and `10x-plan` | Workflow | Users find the unattended path at the right moment | S | No | **Later**: when #323 has fixed the command name |
| 7 | Plan review must stamp `change.md` as `plan_reviewed`; the router prompt forbids editing `change.md` | About 77 of 140 archived plan-review entries report it; `prompts/plan-review-apply.md:7` | Allow the `status` and `updated` fields of `change.md` in that prompt | xycu/agent-smith | Correct status, and one repeated question less | S | No | **Now**, small fix |
| 8 | `lessons.md` still forbids nested subagents; `top.md` allows one child layer | `context/foundation/lessons.md:19-23`, `shared/rules/top.md:14`; about 15 later steps cited the old rule | Rewrite the lesson to match the current rule | xycu/agent-smith | Reviews use the child agents they were designed for | S | No | **Now**, docs only |
| 9 | `REFERENCE.md` says nothing ran against live tdd or goal-implement sessions, and its requirements list omits `10x-tdd` and `10x-e2e` | `docs/REFERENCE.md:160-164`, `:366`; 137 successful `implement` and 6 `implement-tdd` entries | Correct the text. Keep the statement for `10x-e2e`, which has never run | xycu/agent-smith | Documentation users can trust | S | No | **Now**, docs only |
| 10 | Skill presence is a sentence for the orchestrator; no version is checked | `skills/10x-pipeline/SKILL.md:37`, `docs/REFERENCE.md:163` | Check at `init` that the needed skills exist. Report the toolkit version when the CLI manifest has one | xycu/agent-smith | A missing skill is named before the first step instead of failing three times | S | No | **Later**: inside S-15 `actionable-run-prerequisites` |
| 11 | Nothing compares the files two open changes will edit | `WAVES.md` "Lanes" and "Ownership per wave" are kept by hand | A read-only command that reads the `**File**` lines of all open plans and prints overlaps | xycu/agent-smith | Finds safe parallel work from data that exists | M | No | **Later**: after issue 3 |
| 12 | Parallel runs edit the same roadmap cells and lists | Merge experiment below | Write roadmap status once, at archive, when a change runs in its own branch | Workflow | Fewer merge conflicts | S | Yes, for users who read `in-progress` in the roadmap | **Later**: no recorded conflict yet |
| 13 | `test-plan.md` holds risks for each rollout phase; no run receives them | `10x-test-plan` schema, table §3 | Pass the matching row and its risks to `plan` | xycu/agent-smith | A test change starts with its risks | S | No | **Later** |
| 14 | A tool mock that needs a production code change is approved by the generic "take the recommended option" rule | `10x-e2e` mocking reference; `prompts/executor-e2e.md:17` | An explicit answer: report `blocked` | Workflow, with issue 1 | No silent production change from a test step | S | No | **Later**: `10x-e2e` has never run in a pipeline |
| 15 | The domain gate ignores the `undocumented` status and needs English headings | `skills/10x-pipeline/policy.json:91`, `preplan.mjs:60` | Pin the headings in the skill; decide on the status word here | Both | The gate opens when it should | S | No | **Later**: `domain-brief` has never run |
| 16 | A supplied review counts as fresh when its file time is not older than the plan's | `flow.mjs:409-411` | Store the plan's hash in the review and compare it | Both | A copy or checkout cannot change the result | M | Yes, adds a field to the review | **Later**: no failure seen |
| 17 | The CLI pack cannot deliver the plugin | [Group 5](#5-hand-over-and-installation) | Keep the marketplace as the channel. A CLI command that calls `claude plugin install` is optional | Workflow | One documented way to install | M | No | **Later**: the maintainers decide |

## Rejected ideas

| Idea | Reason |
| --- | --- |
| Make waves an output of `10x-roadmap` | A wave needs owned files, and those are known only after planning. In this repository the wave ledger needed 31 commits. The general parts, prerequisites and parallel streams, are already in the roadmap |
| Add owned files to the roadmap template | Same reason: it would be a guess. The plan already has `**File**` lines (row 11) |
| Let the orchestrator start several changes from one command | One run has one worktree, one branch and one pull request (ADR-010, ADR-017). Users can already start several sessions |
| Let the router write `change.md` itself | `10x-new` owns that format. A second writer would create a new contract to keep in step |
| Add `requires` to `change.md` | `10x-new` lists it as out of scope on purpose. The roadmap already stores prerequisites |
| Compare skill version numbers | The skills carry no version. The CLI manifest records one for the toolkit as a whole, and one installation can hold skills from two releases. Testing the format is direct proof |
| Make the parsers accept more forms (`*`, indented rows) | A tolerant reader hides drift. `plan-zero-rows-skips-implement` already chose the strict reader; a clear halt is enough |
| Copy the skill folder through the CLI pack | The scripts resolve through `../../shared/` (`skills/10x-pipeline/SKILL.md:20-28`), and the agents and safety hooks would be missing |
| Move all question handling into the skills to save tokens | The saving is about 550 to 660 tokens in four templates and little elsewhere. Do it for correctness, not cost |
| Shorten `shared/rules/top.md` as part of this work | It is the largest fixed part of each prompt, but it holds the Git, deletion and delegation rules. That needs its own measured change |
| Call `10x-test-plan`, `10x-e2e-setup` or `10x-health-check` as steps | They ask questions, install packages or cover the whole project. A run covers one change |
| Call `10x-implement` | It pauses for a person. `10x-goal-implement` is its unattended sibling |

## Method and limits

- The installed skills were compared by hash with the current upstream source on 2026-12-25. All 36 were identical, so "installed" and "current" mean the same here.
- The archive evidence covers 146 archived changes, 127 of them with a run log. Counts marked "about" come from keyword matches in the logged assumptions.
- The router simulations ran `route.mjs init` in scratch projects. No model was started, and no paid run was made.
- Token figures are characters divided by four, so they are estimates.
- Skill text is paraphrased. Anchors such as `10x-plan:30` mean line 30 of the installed `SKILL.md`. Eleven skills outside the main chain were read closely; for the rest, only the description, the files they read or write and the next-step text were read. Their "leave out" marks are less certain.
- Not checked: whether a step subagent has a question tool, the Codex runner, and the OpenSpec chain.
- **Not done: the discussion with the workflow maintainers.** Issue #326 asks for it before anything is filed there. The owner chose to file issue 1 first, so the discussion can take place in that issue.

## Detailed findings

### 1. From roadmap to runs

**What must a PRD and roadmap record?** The PRD needs nothing new: its requirement ids are already referenced by the roadmap. The roadmap template already records the Change ID, outcome, prerequisites, parallel items, blockers, unknowns and status for each item. For independent work, two things are missing:

| Missing | Where it can come from |
| --- | --- |
| Files a change will edit | The `**File**` lines of its plan, which the router already parses (`state.mjs:300-316`) |
| Proof that a prerequisite is merged | The `done` status in the roadmap on the base branch, written by `10x-archive` |

"Parallel with" in the roadmap comes from the dependency graph alone. Our own roadmap says so and sends the reader to `WAVES.md` for sequencing (`context/foundation/roadmap.md`, "Streams").

**Should waves become a general concept?** No, keep them a local practice. `WAVES.md` adds priority, lanes with owned regions, entry conditions and exit outcomes. That helped here because 100 of 127 runs overlapped another run in time. It also needs constant hand edits, and it drifts. Take the one general part, file overlap, from the plans (row 11).

**Should the orchestrator take a roadmap item and create the change?** Yes. The Change ID is a stable key, and `10x-new` can run without questions when it receives an id and an intent. The orchestrator should call `10x-new`, not write `change.md`. Today the run stops when the file is missing (`chain.mjs:39-42`).

**How do dependencies reach the plan?** Today, only as prose in `change.md`. The frontmatter of all 146 archived changes has the same six keys, none for dependencies. Of 19 "Waits for" pairs in `WAVES.md`, 16 ran in order, two started early and one is not archived.

- `quote-router-in-skill-loops` started while its prerequisite was still running. It went through score, plan and plan review, then stopped in `implement`. It resumed nine days later. Its plan had named the prerequisite.
- That change was not a roadmap item. A roadmap check alone would not have caught it. 13 of the 146 archived changes are roadmap items here, so the benefit is larger in projects that work from the roadmap.

**A `done` status has limits.** `10x-archive` writes it, and archiving is optional in the pipeline. A merged but unarchived change still reads `in-progress`. The archive of S-12 set `done` while none of its three Manual rows was proved. The check must therefore say what it read and allow an explicit override.

**Merge experiment.** Two branches archived two roadmap items in a scratch repository. Adjacent rows with different dates gave three conflicts. Rows that were not adjacent gave one, because both append to `## Done`. Two `in-progress` edits on rows that were not adjacent merged cleanly.

### 2. Contracts between router and skills

#### Contract table

All readers are in `skills/10x-pipeline/scripts/` unless noted. The tests named use fixtures from this repository, not skill text.

| What the router reads | Reader | Defined by | Test | When the skill changes it |
| --- | --- | --- | --- | --- |
| `## Progress` heading | `state.mjs:42-57` | Progress format reference, one identical copy in each of seven skills | `plan-rows`, `crlf-plan` | Fresh plan: the step fails and retries. Supplied plan: planned again |
| `### Phase N`, `#### Automated`, `#### Manual` | `state.mjs:59-69` | Same | `plan-rows`, `executors` | Rows count for no section; phase routing is lost |
| `- [ ] N.M title` at the start of a line | `state.mjs:70-73` | Same | `plan-rows` | Fresh plan: retry. Supplied and reviewed plan: `implement` is skipped |
| Commit SHA after a row | `state.mjs:8-10` | Same | `manualverify`, `executors` | The row cannot be tied to a commit |
| Evidence path after a row | `state.mjs:8-10` | This router | `manualverify` | Not affected by skills |
| `**Verdict**` before the first `##` | `state.mjs:161-207`, `flow.mjs:166-187` | Report templates of the two review skills | `plan-rows`, `openfindings`, `loops` | Unknown word: the review is not accepted, and the message names the allowed words |
| Plan verdicts `SOUND`, `REVISE`, `RETHINK` | `flow.mjs:167` | `10x-plan-review` | Same | Same |
| Code verdicts `APPROVED`, `NEEDS ATTENTION`, `REJECTED` | `flow.mjs:168` | `10x-impl-review` | Same | Same |
| `**Findings**` counts | `state.mjs:237-241` | Both review skills | `openfindings` | Counts read as zero |
| `### F<n>` blocks, `**Severity**`, `**Decision**` | `state.mjs:93` | Both review skills | `openfindings` | Unreadable severity counts as a warning. A renamed decision falls back to the header counts, which can cause a needless re-plan |
| Closed words `FIXED`, `ACCEPTED`, `SKIPPED`, `DISMISSED` | `policy.json:35` | Both review skills | `openfindings` | A new word counts as open |
| Closed word `APPLIED` | `policy.json:35` | This router's prompts | `openfindings` | Not affected by skills |
| `**File**` and `**Files**` lines | `state.mjs:300-316` | Plan template of `10x-plan` | `churn`, `executors` | Risk paths and executor choice miss files, with no message |
| `## Phase N` or `## Faza N` | `steps.mjs:125-137` | Plan template | `executors` | The phase falls back to `implement` |
| `change.md` exists | `chain.mjs:39-42` | `10x-new` | `route`, `isolation` | `init` halts and names `/10x-new` |
| `change.md` `status: archived` | `chain.mjs:46-50` | `10x-archive` | `archive` | An archived change may be treated as open |
| `change.md` `status` at the end | `chain.mjs:205` | Each lifecycle skill | `change-status` | Wrong status in the report; routing is unchanged |
| `change.md` `created` | `chain.mjs:153-157` | `10x-new` | `archive` | The archive step halts with the expected format |
| `research.md` frontmatter `status` | `flow.mjs:207-211` | `10x-research` | `preplan`, `loops` | The step fails |
| Heading that starts with `## Reframed` in `frame.md` | `flow.mjs:212-217` | `10x-frame` | `preplan`, `loops` | The step fails |
| Domain brief `type: refactor-plan` | `flow.mjs:218-223` | This router's prompts | `preplan` | Not affected by skills |
| Repository map `artifact: repo-map` | `policy.json:88` | `10x-repo-map` | `preplan` | The map is ignored; the log gives the reason |
| `## Invariants and policies` table and three status words | `policy.json:89-91`, `preplan.mjs:60` | `10x-domain-distillation` | `preplan` | The gate stays closed; the log gives the reason |
| `## E2E` section with `config` and `seed` | `policy.json:271` | `10x-e2e-setup` | `executors` | Phases use `implement`; **no reason is logged** |
| Warning texts of `10x-archive` | Prompt text, `policy.json:155` | `10x-archive` | None against the skill | The agent must interpret an unknown warning |

The repository map, domain and E2E readers were run on files built from the current skill templates, and all three matched.

**What protects the contract today?** The live KPI workflow runs real toolkit skills, but only the four required ones, on a schedule and at a cost (ADR-025). The OpenSpec chain has a better model: `openspec-contract.test.mjs` compares the router with the real CLI (`docs/REFERENCE.md:826`).

Drift has happened. Four archived reviews used words outside the allowed set, such as "APPROVED WITH CHANGES", and the router passed them. `review-verdict-unknown-passes` fixed that class.

**How should the router learn which skill versions it supports?** By testing the format, not by comparing version numbers:

1. A contract check runs the parsers on the real templates: locally against the installed skills, and in the KPI workflow, which already checks out the toolkit. A public CI run without toolkit access skips it and says so.
2. `init` checks that the needed skills exist (row 10).
3. The report shows the toolkit version for information, when the CLI manifest has one. A missing manifest means "unknown", not an error.

### 3. Interactive skills run unattended

Every prompt tells the agent to decide from evidence when a skill would ask, and to report `blocked` when no evidence exists (`shared/policy.json:97`). Some prompts add specific answers.

| Skill | Where it asks | How the router answers | Needs its own mode |
| --- | --- | --- | --- |
| `10x-plan` | Question tool missing (`:30`), low confidence in the frame (`:98`), complexity and question budget (`:147-172`), interview (`:184-311`), approach (`:363-375`), phases (`:397-407`), clipboard (`:450-460`), final iteration (`:479-485`, `:592-598`) | Generic text only. Nothing covers the clipboard | **Yes, first** |
| `10x-frame` | Echo (`:85-96`), two or three questions (`:102-108`), narrowing (`:157-171`), next step (`:299-326`) | Specific prompt | Yes: move the existing answers |
| `10x-tdd` | Missing runner or existing code (`:84-133`), mixed or unsuitable phase (`:154-195`), manual gate (`:241-256`), commit and next phase (`:258-293`) | Specific prompt | Yes: move the existing answers |
| `10x-e2e` | Setup or feature missing (`:96-109`, `:155-167`), mixed phase (`:178-223`), manual gate (`:278-301`), next phase (`:313-332`), mock approval (reference file) | Specific prompt. Mock approval has only the generic rule | Yes, with a separate answer for mocks |
| `10x-archive` | Repoint SHAs (`:128`), warnings (`:130-147`), pull request lookup (reference file) | Specific prompt | Yes for the default answers. The blocking rules stay in the router |
| `10x-plan-review` | Triage (`:241-254`), each finding (`:328-357`) | Specific prompt | Yes: "apply clear fixes, leave the rest pending" |
| `10x-impl-review` | Triage (`:345-358`), each finding (`:376-424`), lesson (`:413-422`) | Specific prompt; lessons become candidates | Same |
| `10x-research` | Only when the scope is unclear (`:48-54`) | Generic text | No |
| `10x-goal-implement` | Never (`:56-58`) | Not needed | No. It is the model for the others |

Questions about a missing argument are left out: the router always passes the change id.

**Conflicts.** No rule says that the prompt wins over the skill. `top.md:23-24` orders only the rules inside the prompt.

| Topic | Skill | Router | Result today |
| --- | --- | --- | --- |
| Restore after the break-check | `git checkout -- <file>` (`10x-goal-implement:139`) | Forbidden (`top.md:7`) and denied by the hook | The step improvises. One run skipped the check |
| No question tool | Stop (`10x-plan:30`) | Decide | The agent chooses. 119 of 124 first-plan entries succeeded |
| `change.md` after plan review | Stamp it (`10x-plan-review:258`) | Do not touch it (`plan-review-apply.md:7`) | Not stamped, and reported again in each run |
| Pull request lookup in archive | Uses `gh` | Denied by the hook | The lookup never works inside a step |
| Child agent type | Generic types | `agent-smith:step` only (`top.md:16`) | Router wins. Many reviews use no child at all |
| Full test suite | Run it in each phase | Run the covering tests (`top.md:22`) | Router wins, by an explicit rule |
| Decision words | `FIXED` and others | `APPLIED` or `PENDING` | Both are read |
| Commit type | `chore` allowed (`10x-goal-implement:211`) | `chore` not allowed (`policy.json:148`) | Prompt wins by inference |

**Token cost.** A rendered `plan` prompt has about 2,400 tokens, an `implement` prompt about 2,300 and an `impl-review` prompt about 3,100. `top.md` alone is about 1,900 of them. The skill text is far larger: about 19,000 tokens for `10x-plan` with its references and 9,000 for `10x-goal-implement`.

| Template | Text that only answers questions | Share of the template |
| --- | --- | --- |
| `implement-e2e` | about 660 tokens | 67% |
| `frame` | about 630 | 80% |
| `implement-tdd` | about 620 | 70% |
| `archive` | about 550 | 85% |
| `impl-review` | about 220 | 21% |
| `plan-review` | about 140 | 24% |
| `plan`, `implement`, `research` | 0 | 0% |

Text that repeats the skill, such as the Progress row format and the shape of a finding, costs about 40 to 120 tokens per prompt.

### 4. Skills that are not used yet

| Mark | Skills | Use |
| --- | --- | --- |
| **Call** (already) | `10x-plan`, `10x-plan-review`, `10x-goal-implement`, `10x-impl-review`, `10x-research`, `10x-frame`, `10x-tdd`, `10x-e2e`, `10x-archive` | No change |
| **Call before the run** (new) | `10x-new` | Creates the change from a roadmap item (row 5) |
| **Read its output** (already) | `10x-repo-map`, `10x-domain-distillation`, `10x-e2e-setup` | Keep. Fix row 15 later |
| **Read its output** (new) | `10x-roadmap`, `10x-test-plan` | Outcome and prerequisites; the matching risk row (rows 5 and 13) |
| **Hand over to it** | `10x-lesson` | The report already prints the commands |
| **Hand over to it** (new) | `10x-ui`, `10x-e2e-setup` | `10x-ui` prepares a change that a run can continue. Suggest `10x-e2e-setup` when a phase needs a browser and no setup record exists |
| **Leave out** | `10x-status` | The router already reads Progress; the skill writes no file |
| **Leave out** | `10x-impl-review-ci`, `10x-observability-audit`, `10x-health-check` | They work after the pull request or on the whole project. Document that `10x-impl-review-ci` writes the same review file |
| **Leave out** | `10x-implement` | Needs a person; its unattended sibling is used |
| **Leave out** | `10x-init`, `10x-shape`, `10x-prd`, `10x-tech-stack-selector`, `10x-bootstrapper`, `10x-stack-assess`, `10x-infra-research` | Project setup and interviews |
| **Leave out** | `10x-agents-md`, `10x-rule-review`, `10x-configure-hook` | Maintenance of the agent setup |
| **Leave out** | `10x-idea-check`, `10x-mom-test`, `10x-opportunity-map`, `10x-ray` | Idea stage and teaching |

In the archive, `10x-e2e`, `10x-frame` and the domain step have never run as pipeline steps. `10x-research` ran three times and `10x-tdd` six times. Evidence about the main chain is strong; evidence about these is weak or absent.

### 5. Hand-over and installation

**Where should the skills point to the orchestrator?**

| Place | Today | Proposal |
| --- | --- | --- |
| `10x-new`, after creating the change (`:111-133`) | Suggests plan, research or frame | Add the orchestrator as an option. This is the best place |
| `10x-plan`, after the plan is approved (`:454-470`) | Suggests `/10x-implement` | Add the orchestrator: it continues from this plan |
| `10x-roadmap`, next move (`:710`) | Suggests `/10x-plan` | Add it after issue 3 is done |
| `10x-test-plan`, `10x-ui`, `10x-frame`, `10x-research` | Suggest the next skill | Later, if the first two prove useful |

These messages can only print or copy the command. The pipeline skill disables automatic invocation, so another skill cannot start it (`README.md`, "Claude Code invocation").

**Can a run start from an approved plan?** Yes. Eight archived runs did, and all eight began with plan review. The simulations show the details:

| Supplied files | First step |
| --- | --- |
| No plan | `score`, then `plan` |
| Plan | `plan-review`; no new planning |
| Plan and a newer `SOUND` review | `implement` |
| Plan and a `REVISE` review with all findings fixed | `implement` |
| Plan and a `REVISE` review with one open warning | `implement`, within the default tolerance |
| Plan and a review with an open critical finding | Halt with instructions |
| Plan changed after its review | `plan-review` again |
| Plan without `## Progress` | `score`, then planning again. **Gap** |
| `SOUND` review, Automated rows written as `* [ ]` | `manual-verify`; `implement` is skipped. **Gap** |

`plan-zero-rows-skips-implement` fixed the second gap for plans written by a run. It left supplied plans out of scope on purpose (its `plan.md:37`). The hand-over message would make supplied plans common, so close both gaps first.

**How does a 10xDevs user install the orchestrator?** Through the plugin marketplace, next to the workflow skills. The two do not collide: plugin skills have a prefix, and the CLI pack installs unprefixed skills.

| Option | For | Against |
| --- | --- | --- |
| **Marketplace (recommended)** | Delivers the skill, `shared/`, agents and hooks together, with its own releases | A second install step |
| Copy through the CLI pack | One channel | Breaks the script paths and drops the agents and hooks |
| CLI command that calls `claude plugin install` | One step for course users | New behaviour for the CLI, and Claude Code only. The maintainers decide |

`claude plugin install <plugin> --marketplace <source>` adds the marketplace and installs in one command, so the hand-over message can carry a single line. Do not install the combined plugin and the split plugin together for long: both hook sets would then run.

## Following one change

**Trace A, from PRD to archive: S-13 `openspec-2-upgrade`, 2026-11-16.** It is a medium change. It was chosen because it starts in the PRD.

| Stage | What happened | Manual step, repeated question or lost context |
| --- | --- | --- |
| PRD | FR-020 marked must-have by the owner | None |
| Roadmap | Item S-13 with outcome, PRD references and no prerequisites | None |
| Schedule | Wave 2 in `WAVES.md` | **Manual:** order and entry condition kept in a second file |
| Create | `change.md` | **Manual:** outcome, links and starting revision copied by hand |
| Start | Goal text of 885 characters | **Manual:** repeats the roadmap item and names the roadmap and wave files, because the router reads neither |
| Run | score, plan, plan review, implement, manual verification twice, implementation review | **Repeated:** four of seven steps report that child token use is unknown |
| Proof | Rows 3.4 and 3.5 stayed open | **Lost:** row 3.5 asked for the pull request and its CI, which exist only after the run |
| Publish | Pull request #208, squash-merged | None |
| Close | Two commits for acceptance and deferral, one for the archive | **Manual:** row 3.4 deferred to S-20 by hand; roadmap and `WAVES.md` updated |

**Trace B, a small change: `openspec-critical-none-placeholder`, 2026-11-21.** Two hours, four steps, no findings in either review.

- It came from an audit, not from the PRD. `WAVES.md` links it to S-19; the roadmap has no link back.
- Plan review reported the `change.md` conflict (row 7). Implementation review used no child agents and cited the outdated lesson (row 8).
- After the squash merge, two commit SHAs in Progress had to be rewritten at archive time. 33 archived changes have such a record.

**Across the archive**

- 69 of 127 runs ended with open Manual rows, 155 rows in total. Most needed a live session, CI, a pull request or a merge.
- 14 steps stopped for a person, in 11 changes. The most common causes were an owner decision (4) and live proof the step could not get (4).

## Issues for the top three

The owner approved these texts, and all three were filed on 2026-12-25: issue 1 in the workflow source repository, issue 2 as [#365](https://github.com/xycu/agent-smith/issues/365) and issue 3 as [#366](https://github.com/xycu/agent-smith/issues/366).

### Issue 1: workflow source repository

> **Title:** Add a documented unattended mode to the workflow skills, starting with `10x-plan`
>
> **Problem.** The skills can run as steps of an unattended pipeline. `10x-goal-implement` supports this: it states that nobody is watching and how to decide. The other skills in the chain do not. `10x-plan` tells the agent to stop when no question tool is available, so a caller must contradict the skill in its own prompt. Which text wins is not defined.
>
> A second problem is in `10x-goal-implement`. Its break-check restores the file with `git checkout -- <file>`. Pipelines that protect uncommitted work block that command. In one project's archive, eight implementation steps in seven changes used an improvised restore instead.
>
> **Proposal**
> 1. Define how a caller selects the unattended mode, in the same way for every skill, for example with one line in the prompt.
> 2. `10x-plan`: in this mode, decide from the repository, the change folder and the lessons, and record each decision as an assumption. Report a blocker when there is no evidence. Cover the question budget, interview, approach, phases, clipboard and final iteration.
> 3. `10x-goal-implement`: restore the break-check from a saved copy or by reversing the edit, then confirm that the file equals its staged version.
> 4. Then add the mode to `10x-frame`, `10x-tdd`, `10x-e2e` and `10x-archive`. For the two review skills, define an unattended triage: apply clear fixes and leave the rest pending.
> 5. `10x-e2e`: a mock that needs a production code change is a blocker in this mode, not a recommended default.
>
> **Out of scope.** Interactive behaviour, file formats, verdicts and decision words stay the same.
>
> **Done when**
> - [ ] `10x-plan` completes in a session without a question tool and lists its assumptions.
> - [ ] The same skill still asks its questions in an interactive session.
> - [ ] The break-check runs without a command that discards uncommitted work.
> - [ ] The other skills have the mode, or a follow-up issue.

### Issue 2: xycu/agent-smith

> **Title:** Refuse a supplied plan the router cannot read, and test the skill contract
>
> **Problem.** A run can start from a plan the user already approved. Two inputs give a wrong result:
>
> | Supplied plan | Result today |
> | --- | --- |
> | `SOUND` review, Automated rows written as `* [ ]` | The router goes to `manual-verify`. `implement` never runs |
> | No `## Progress` section | The router starts `score` and then plans again over the approved plan |
>
> `plan-zero-rows-skips-implement` fixed this for plans written by a run and left supplied plans out of scope.
>
> The router also depends on headings, verdicts and decision words defined by the workflow skills. Our tests use our own fixtures, so a change in a skill shows up first in a paid run.
>
> **Proposal**
> 1. At `init`, halt when a supplied plan has no `## Progress`, or has no readable Automated row. Name the file and the expected format. A plan whose Automated rows are all ticked still goes to review.
> 2. Put the contract list from the research of #326 in `docs/REFERENCE.md`.
> 3. Add a check that runs the parsers on the templates of the real skills. It reads the installed skills or a given folder, and it reports "skipped" when there are none.
> 4. Run the check in the live KPI workflow before a model starts, including its dry run.
>
> **Out of scope.** Accepting more row formats, comparing version numbers, copying skill text into this repository.
>
> **Depends on** stage 3 of #323, because both change the router files.
>
> **Done when**
> - [ ] Tests cover both supplied plans above, a plan with every row ticked, and a plan with only Manual rows.
> - [ ] The check passes with the current skills and fails when a heading, verdict or row format is changed in a copy.
> - [ ] Archived plans read the same as before.

### Issue 3: xycu/agent-smith

> **Title:** Start a run from a roadmap item and check its prerequisites
>
> **Problem.** The roadmap records an outcome, a Change ID and prerequisites for each item. The orchestrator uses none of them. The user creates the change folder, copies the outcome into the goal and checks by hand that earlier work is merged. If the check is missed, the run spends several steps before it stops.
>
> **Proposal**
> 1. When the change folder is missing and the id matches exactly one Change ID in `context/foundation/roadmap.md`, the orchestrator calls `/10x-new` with that id and the item's outcome. The router does not write `change.md`.
> 2. When no goal is given, use the item's outcome as the goal.
> 3. Before the first step, read the item's prerequisites from the roadmap on the base branch. Halt when one is not `done`, and name it with its status.
> 4. Let the user continue with an explicit override, recorded in the report. A merged change that was not archived still reads `in-progress`, so the override is needed.
> 5. A change without a roadmap, or without a matching item, runs as it does today.
>
> **Out of scope.** Starting several changes, waves, writing to the roadmap, prerequisites written only as prose.
>
> **Open questions**
> - Is a halt the right default, or a warning?
> - How is external state in the prerequisites field shown? The template allows it beside item ids, and the router cannot verify it.
>
> **Depends on** stage 3 of #323.
>
> **Done when**
> - [ ] Tests cover a finished prerequisite, an unfinished one, an unknown id, external state, the override, no match and no roadmap.
> - [ ] A run started with a roadmap Change ID alone reaches its first step with the item's outcome as its goal.

## Answers to the checklist

| Question group | Status |
| --- | --- |
| 1. From roadmap to runs | Answered |
| 2. Contracts between router and skills | Answered |
| 3. Running interactive skills unattended | Answered. Whether a step has a question tool was not tested |
| 4. Skills that are not used yet | Answered. Marks for skills outside the main chain are less certain |
| 5. Hand-over and installation | Answered. The CLI wrapper needs the maintainers |

## Related documents

- [WAVES.md](../WAVES.md), the local schedule
- [Roadmap](../../foundation/roadmap.md), especially S-15 `actionable-run-prerequisites`
- [Routing reference](../../../docs/REFERENCE.md)
- [ADR-026](../../../docs/ADR/ADR-026-shared-core-and-chain-interface.md), the shared core and the two plugins
- [`plan-zero-rows-skips-implement`](../../archive/2026-11-19-plan-zero-rows-skips-implement/plan.md)
- [`openspec-2-upgrade`](../../archive/2026-11-16-openspec-2-upgrade/change.md), Trace A
- [`openspec-critical-none-placeholder`](../../archive/2026-11-19-openspec-critical-none-placeholder/change.md), Trace B
- [Issue #327](https://github.com/xycu/agent-smith/issues/327), the guide that uses these findings

## Open questions for the owner

1. Who discusses issue 1 with the workflow maintainers?
2. May the small fixes in rows 7, 8 and 9 go together in one change?
