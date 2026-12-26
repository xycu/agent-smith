# Rename to orchestrate, Migration and Breaking Release (Stage 3 of Issue 323) Implementation Plan

## Overview

Give the two plugins their final names in the source, give the runtime files the neutral name `orchestrate`, stop with a clear message on old runs and old policy files, and ship version 2.0.0. One change and one pull request cover it.

The owner accepted D1, D2 and D4 on 2026-12-25 and answered D3 on 2026-12-26. Nothing is implemented.

## Current State Analysis

Line numbers were checked again on 2026-12-26 at `29b087c8` (v1.21.1). The research is `context/changes/orchestrate-rename/research.md`; the list of files that hold an old name is `evidence/command-reach-files.md`.

- `tools/build-plugins.mjs` already builds `10x-orchestrate` and `openspec-orchestrate` with every release and publishes them on the branch `plugins`. It gets there by replacing `agent-smith:` names in copied text. Inside, the plugins still use `10x-pipeline`, `openspec-pipeline`, `agent-smith/` run folders and `agent-smith-policy.json`.
- `main` still offers the combined plugin `agent-smith` with the source `./`.
- Five separate places read the policy file: `state.mjs:68`, `run-identity.mjs:17`, `prepare-run.mjs:473`, `prepare-run-gates.mjs:6` and `open-pr.mjs:41`.
- `route.mjs:916` loads the policy before it knows the chain.
- The CI runs the shared and skill tests twice: once from the repository and once from the built copies.

## Desired End State

- `/10x-orchestrate` and `/openspec-orchestrate` start the two chains. The prefixed forms also work. Row 4.9 proves the short form first; if it fails, the owner decides, because issue 323 requires it.
- A run writes to `<change>/orchestrate/`, on the branch `orchestrate/<id>`, in `.claude/worktrees/orchestrate-<id>`, with recovery refs under `refs/orchestrate/`.
- The 10x chain reads `context/foundation/orchestrate-policy.json`. The OpenSpec chain reads `openspec/orchestrate-policy.json` and needs no `context/` folder.
- An old run that is not archived or a leftover `agent-smith-policy.json` stops the command before anything is written. The message says what to do.
- A Claude Code user of `agent-smith` becomes a user of `10x-orchestrate` with one marketplace update.
- `agent-smith` remains only in history, in the migration code and notes, and in the exceptions this plan lists.
- For the same inputs, step order, model, effort and limits equal the last 1.x release.

### Key Discoveries:

- Claude Code users need not add the marketplace again. Their marketplace keeps the local key `agent-smith`, so they install the second plugin as `openspec-orchestrate@agent-smith`. A new user gets the marketplace `10x-orchestrate`. (`evidence/command-marketplace-rename.md`)
- Codex users must remove and add the marketplace again. `codex plugin marketplace upgrade` fails on the new name. Keeping the old name would not help them, because Codex ignores `renames`.
- OpenSpec 2.0.0 ignores `openspec/orchestrate-policy.json`.
- After the merge and before the release, the catalog on `main` already points to the branch `plugins`, which still holds the builds of the last 1.x release. Those builds work and can finish old runs, but their commands are the old ones.

## One Change or Several

One change with one pull request. Reasons:

1. **The reach overlaps.** 104 files hold a runtime name, 97 hold a public name and 55 hold both. A second change would edit more than half of the files again.
2. **Users migrate once.** `main` is what users install. Two breaking merges would rename their run folders in one update and their commands in the next.
3. **The halts need the rename.** A halt for old runs has a meaning only when new runs use another folder. Without the halt, the rename would silently start old runs again.
4. **One revert.** The squash commit is the unit of rollback.
5. **The rest cannot come earlier.** The forwarders and the double test run protect the combined plugin, which ships until this change.

The review cost of a large diff is handled inside the change: each phase is at least one commit, and a commit that only renames holds nothing else.

## Owner Decisions

The plan uses the proposal when it says "default". The owner accepted D1, D2 and D4 as proposed on 2026-12-25. D3 was answered on 2026-12-26: `Orchestrate <orchestrate@ksycki.pl>`. For D5 to D10 the proposal applies until the owner says otherwise.

| # | Decision | Proposal | Alternative and its cost |
| --- | --- | --- | --- |
| D1 (accepted) | One pull request for all of stage 3 | Yes (reasons above) | Runtime names first, public names second: two migrations for users |
| D2 (accepted) | Policy file per chain | `context/foundation/orchestrate-policy.json` (10x) and `openspec/orchestrate-policy.json` (OpenSpec). A project with both chains keeps shared settings in both files | One file plus an OpenSpec override on top: an OpenSpec-only project could still need `context/` |
| D3 (accepted) | Co-author of the commits, today `Agent Smith` with an address that belongs to a GitHub account of its own | Name `Orchestrate`, address `orchestrate@ksycki.pl`. The GitHub account is the same one, renamed from `agent-smith-exile` to `orchestrate-conductor` | Keep the identity: then it is a listed exception to "only in history" |
| D4 (accepted) | Order with the open issues | Merge the headless capture change first, as agreed. Also merge the fix of [issue 352](https://github.com/xycu/agent-smith/issues/352) first, because users with open runs stay on the last 1.x release and `open-pr.mjs` can publish secret files there. Issues 353 to 361 wait until after stage 3 unless already in progress | Fix 352 after stage 3: the last 1.x release keeps the fault |
| D5 | Time of the repository rename | Shortly before the merge, in the same sitting (row 7.1) | Keep the repository name: every URL stays `xycu/agent-smith`, and row 4.7 changes its expected value |
| D6 | Header image of the README, a film photo | Remove it | The owner supplies a new image |
| D7 | The open run `first-attempt-drop-unmeasured` (its rows 2.1 to 2.3 wait for the owner) | Leave it on the plugin version it is pinned to. It needs no edit | Close and archive it before the release |
| D8 | A finished old run that is not archived yet | It stops the new version too, and the message says to archive the change. The state folder cannot serve both versions | Ignore runs whose outcome is `done`: the change folder would then hold two run folders |
| D9 | Name of the source checkout as a plugin | `orchestrate`. It is for development and tests, and no catalog lists it | Remove the root manifests: the tests and `--plugin-dir` need a built copy each time |
| D10 | Name of the catalog on the branch `plugins`, today `agent-smith-plugins` | `10x-orchestrate`, the same as on `main`. It stays an internal build output and the README stops advertising it | Keep the name: another exception |

## What We're NOT Doing

- No implementation while a release pull request is open. The changes of D4 are merged.
- No rename of the GitHub repository by an agent. It is a manual row.
- No automatic migration. The router does not move run folders, branches, refs or policy keys.
- No edit of archives, old ADR text, changelog entries, old tags or existing local refs, branches and worktrees.
- No new routing features. Chain ids stay `10x` and `openspec`.
- No second repository, no skill-only channel, no division of `docs/REFERENCE.md`.
- No change of the Live KPI protocol labels `agent-smith/live-kpi/diagnostics-v1` and `agent-smith/live-kpi/toolkit-v1`. Stored measurements depend on them.
- No fix of issues 353 to 361.

## Implementation Approach

The runtime names go first, then the policy files, then the halts. The public names and the catalog follow, then the CI and the documents. The release steps belong to the owner.

### Names

| Today | New | Defined in |
| --- | --- | --- |
| `<change>/agent-smith/` | `<change>/orchestrate/` | `shared/scripts/chains.mjs` (`STATE_DIR`) |
| branch `agent-smith/<id>` | `orchestrate/<id>` | `shared/policy.json` `isolation.branchPrefix` and the fallbacks |
| `.claude/worktrees/agent-smith-<id>` | `.claude/worktrees/orchestrate-<id>` | `prepare-run.mjs` |
| `refs/agent-smith/…` | `refs/orchestrate/…` | `shared/policy.json` `isolation.rollback.ref` |
| `agent-smith-<hash>.lock`, `agent-smith-setup-<branch>` | `orchestrate-<hash>.lock`, `orchestrate-setup-<branch>` | `run-lock.mjs`, `prepare-run.mjs` |
| `<!-- agent-smith:pr … -->`, `<!-- agent-smith:pr-report … -->` | `<!-- orchestrate:pr … -->`, `<!-- orchestrate:pr-report … -->` | `open-pr.mjs`, `pr-comment.mjs` |
| `context/foundation/agent-smith-policy.json` | see D2 | `shared/scripts/chains.mjs` (`policyFile`) |
| `agent-smith <id> step <n> <step>` (dispatch description) | `orchestrate <id> step <n> <step>` | `claude-usage.mjs` and both `SKILL.md` |
| `agent-smith-hook`, `agent-smith-bash` receipts, `.agent-smith-probe-`, temporary folders, `clientInfo` | the same with `orchestrate` | the runner scripts |
| `.agent-smith-write-probe-*` (Write preflight of the orchestrator) | `.orchestrate-write-probe-*` | both `SKILL.md`, `docs/REFERENCE.md` |
| skill `10x-pipeline` | `10x-orchestrate` | folder, frontmatter `name`, `chains.mjs` |
| skill `openspec-pipeline` | `openspec-orchestrate` | folder, frontmatter `name`, `chains.mjs` |
| plugin and marketplace `agent-smith` | plugins `10x-orchestrate`, `openspec-orchestrate`; marketplace `10x-orchestrate` | `.claude-plugin/marketplace.json`, builder |
| root manifests `agent-smith` | `orchestrate`, a development identity that no catalog lists | `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json` |

The hook variables `AGENT_SMITH_*` need no edit. Since v1.20.0 they come from the plugin name.

"The last 1.x release" means the newest 1.x tag when phase 1 starts: v1.21.1 (`29b087c8`). The messages use the words and not a number, because another 1.x release can still follow.

### Allowed places for the old name

`CHANGELOG.md`, `context/`, `openspec/changes/archive/`, `docs/ADR/`, and:

- `shared/scripts/chains.mjs`: the old folder name, prefix and policy path as constants, and the text of the two halt messages. Other scripts import them.
- `shared/scripts/step-guard.mjs` keeps `refs/agent-smith/` protected with a literal of its own, because the hook hash covers each file that the hook loads, and `init-permissions.mjs` keeps recognising old worktree grants.
- `.claude-plugin/marketplace.json`: the `renames` entry.
- `README.md` and `docs/REFERENCE.md`: only inside the upgrade section.
- `tools/live-kpi-diagnostics.mjs` and `tools/live-kpi.mjs`: one protocol label each.
- Tests of these places.

A test holds this list (phase 6).

## Critical Implementation Details

**No router run implements this plan.** The phases run with `/10x-implement` on an ordinary branch, so this change folder holds no run folder. This repository's own policy file moves last (phase 6), because an installed 1.x plugin stops reading its limits at that moment.

**Order of the checks.** Old run first, leftover policy file second, everything else after. A user with both must finish the run with the old version, and that version still needs the old policy file.

**No default chain for a policy reader.** `chainInfo()` without an argument returns 10x. A forgotten argument would silently read the wrong file, so the policy functions refuse a missing chain.

**Order in `route.mjs` `main()`.** Today: policy, chain modules, validation, chain. New: old-run check, chain from the table and the disk, policy of that chain, chain modules, validation. `verify-archive` uses no policy and skips both checks.

## Phase 1: Neutral runtime names

### Overview

New runs use `orchestrate` everywhere. Archived old runs stay readable.

### Changes Required:

#### 1. Constants

**File**: `shared/scripts/chains.mjs`

**Intent**: One source for the folder name, so no script spells it.

**Contract**: Exports `STATE_DIR = "orchestrate"` and `OLD_STATE_DIR = "agent-smith"`. `runStateDir(changeDir)` returns the new folder when it exists, else the old one when it exists, else the new one. Only the archive readers in item 3 call it.

#### 2. Run folder, branch, worktree, refs, locks and markers

**File**: `shared/scripts/run-lock.mjs:11,16`, `run-identity.mjs:38,108`, `state.mjs:696`, `isolation.mjs:289,727,746,751,809`, `prepare-run.mjs:158,210,298,375,408,438,475,483,522,626,649`, `open-pr.mjs:20,383,429`, `pr-comment.mjs:73,81,111`, `pr-common.mjs:59-60`, `runner-dispatch.mjs:41`, `route.mjs:9,14,851,875-883`, `skills/10x-pipeline/scripts/chain.mjs:200`, `skills/10x-pipeline/scripts/flow.mjs:247`, `skills/openspec-pipeline/scripts/chain.mjs:116`, `skills/openspec-pipeline/scripts/openspec.mjs:106`, `shared/policy.json:89,93`

**Intent**: Replace the old names as the table says.

**Contract**: `pr-common.mjs` accepts a report only in a folder `orchestrate`. A report of an old run is posted with the last 1.x release, because the new markers would not find the old comment.

#### 3. Archive readers

**File**: `shared/scripts/route.mjs:286` (`verifyArchive`), `:324-339` (`locateSide`), `:394` (`readSide`), `:851` (`storedChain`, archive branch only); the report path in both `chain.mjs` files

**Intent**: `verify-archive`, `compare` and the ownership of an archived name keep working for old runs.

**Contract**: These read-only paths go through `runStateDir`. When both folders exist, the new one wins.

#### 4. Runner names

**File**: `shared/scripts/claude-usage.mjs:20,23`, `claude-hook.mjs:57`, `step-guard.mjs:553,893`, `run-claude.mjs:30,235,240-241`, `run-codex.mjs:142,306`, `runner-toolkit.mjs:77`, `claude-capture.mjs:169`, `permission-probe.mjs:21,34,40`, `init-permissions.mjs:72,93,98`

**Intent**: Rename receipts, probe names, temporary folders and the dispatch description.

**Contract**: The step guard protects `refs/orchestrate/` and `refs/agent-smith/`. The warning about stale grants matches both worktree prefixes. The receipt writers and `run-claude.mjs` change together.

#### 5. Prompts, rules, skill text and policy text

**File**: `skills/10x-pipeline/SKILL.md`, `skills/openspec-pipeline/SKILL.md`, `skills/openspec-pipeline/policy.json:19,23`, `skills/openspec-pipeline/prompts/os-apply.md:1,20,22`, `os-verify.md:11`, `prompts/README.md:9`, `shared/rules/top.md:1,8`, `shared/policy.json:66` (D3)

**Intent**: The orchestrator and the steps use the new paths and the new dispatch description.

**Contract**: The description in both `SKILL.md` files equals the text that `claude-usage.mjs` builds. The two `## Anti-stall rules` sections stay identical.

#### 6. Live KPI fixture

**File**: `tools/live-kpi-fixture.mjs:73,75`, `tools/live-kpi-run.mjs:105`, `tools/live-kpi.mjs:201`, `tools/live-kpi-history.mjs:67`

**Intent**: The measurement finds the renamed worktree, branch and run folder.

**Contract**: The history author becomes `Orchestrate KPI`. `live-kpi-diagnostics.mjs:9` and `live-kpi.mjs:403` stay as they are.

#### 7. Tests

**File**: every file of `shared/test/`, `skills/10x-pipeline/test/`, `skills/openspec-pipeline/test/` and `tools/test/` that `evidence/command-reach-files.md` lists

**Intent**: Move the expectations to the new names. Add cases for old archives in `verify-archive`, `compare` and the ownership of an archived name, and for the guard on both ref folders.

### Success Criteria:

#### Automated Verification:

- The tests of the changed files pass
- An archive that holds only `agent-smith/` passes `verify-archive`, works as a side of `compare` and still owns its name; the new tests prove it
- `git grep -n "agent-smith/" -- shared/scripts 'skills/*/scripts'` shows only the constants and messages of the allowed list and the policy path that phase 2 replaces

---

## Phase 2: One policy file per chain

### Overview

Each chain reads its own project policy. The old file stops every reader.

### Changes Required:

#### 1. Path and leftover check

**File**: `shared/scripts/chains.mjs`, `shared/scripts/run-identity.mjs:15-34`

**Intent**: The chain table owns the path. One helper finds the file or refuses the old one.

**Contract**: Each `CHAINS` row gets `policyFile`. `projectPolicyFile(root, chain)` in `run-identity.mjs` returns the path. It throws when `context/foundation/agent-smith-policy.json` exists under `root`, also when the new file exists too. `chain` is required here and in `readIsolationPolicy`. Message:

```
Found context/foundation/agent-smith-policy.json, which this version does not read. Finish open agent-smith runs with the last 1.x release first. Then move the keys to context/foundation/orchestrate-policy.json (10x) or openspec/orchestrate-policy.json (OpenSpec), remove the old file and commit the change. Nothing was written.
```

#### 2. Readers

**File**: `shared/scripts/state.mjs:55-95,209-211` (`mergedPolicy`, `loadPolicy`, `loadPrices`), `flow.mjs:71` and `route.mjs:642` (callers of `loadPrices`), `route.mjs:916` and the start of `main()`, `runner-dispatch.mjs:25`, `prepare-run.mjs:341,382,473-474,620,651`, `prepare-run-gates.mjs:6` (`readReadiness`), `open-pr.mjs:41,144`

**Intent**: Every reader uses the file of the selected chain.

**Contract**: `loadPolicy(chain, onError)` and `loadPrices(chain)`, both with a required chain. `loadPrices` hides errors today, so a missing chain must not end as "no prices". `route.mjs` resolves the chain first. `prepare-run.mjs` looks for the old path in the branch tree before it attaches the branch.

`prepare-run-gates.mjs` reads the policy from `HEAD` of the new worktree. At that point the setup has already made the branch, the worktree and the setup file, and a retry stays on the old start commit. So the `created` case checks the `HEAD` tree of the original checkout for the old path before `addExclude` and `writePending`. A user who moved the file but did not commit the move gets the message there, with nothing written. `readCoAuthor` in `open-pr.mjs` stays tolerant: a policy problem there never blocks the publication.

#### 3. Messages

**File**: `shared/scripts/state.mjs:185,235`, `flow.mjs:367,604`, `init-usage.mjs:85`, `isolation.mjs:264`, both `SKILL.md` files

**Intent**: Every message names the file of the chain in use.

**Contract**: `policyProblems`, `hostProblem` and the constant `ISOLATION_OFF` know no chain today and get it as a parameter. A key that belongs to a chain that is not installed keeps failing in the present validation. Its message names the file. No new rule is added, because each built plugin holds one chain.

#### 4. Tests

**File**: `shared/test/override-json.test.mjs`, `policy-layers.test.mjs`, `isolation.test.mjs`, `prepare-run-cases.mjs`, `init-usage-cases.mjs`, `init-permissions-cases.mjs`, `open-pr-cases.mjs`, `coauthor.test.mjs`, `codex-chain.test.mjs`, `host-integration.test.mjs`, `helpers.mjs`, `skills/10x-pipeline/test/policy-validate.test.mjs`, `skills/openspec-pipeline/test/openspec-helpers.mjs`, `openspec-chain.test.mjs`, `tools/test/one-chain.test.mjs`, `both-skills.test.mjs`, and the other listed files that write the old path

**Intent**: Prove the path per chain, the halt in each of the five readers, both files present, a price override in the report and in `status` of an OpenSpec run, and an OpenSpec run without `context/`. One setup case has the move of the policy file uncommitted; it then commits the move and runs the setup again with success.

### Success Criteria:

#### Automated Verification:

- The tests of the changed files pass
- With only the old file, with both files, and with the old file only in the branch tree or in `HEAD`, the command stops with the message; files, refs, worktrees and setup files are unchanged, and a retry after the fix works
- An OpenSpec run goes from `init` to the archive in a project without `context/`, with a limit and a price read from `openspec/orchestrate-policy.json`
- An override for one chain does not change a run of the other chain

---

## Phase 3: Stop on unfinished old runs

### Overview

The new router never continues, restarts or shadows a run of an old version.

### Changes Required:

#### 1. The check

**File**: `shared/scripts/run-identity.mjs`

**Intent**: One function answers whether a folder holds old state of a change.

**Contract**: `oldRunAt(root, id)` looks under the live root of every chain for `<id>/agent-smith/meta.json` or `run.jsonl` and returns the path or null. It reads the chain table and the disk only. An unreadable or damaged file counts as an old run. Message:

```
Change <id> has an agent-smith run at <path>. This version cannot continue it. Finish it with the last 1.x release. If the run has ended, archive the change. Nothing was written.
```

#### 2. Router and scripts

**File**: `shared/scripts/route.mjs` (`main()`), `shared/scripts/open-pr.mjs`, `shared/scripts/pr-comment.mjs`

**Intent**: `init`, `next`, `status`, `usage` and `risk` stop before the lock and before any write. The two publication scripts report the same problem in their JSON.

**Contract**: `verify-archive` and `compare` skip the check for old runs, because they only read. `compare` still needs a policy, so it stops on a leftover policy file.

#### 3. Setup

**File**: `shared/scripts/prepare-run.mjs` (before the policy is read, and before the branch is attached at `:473-483`)

**Intent**: The setup finds an old run that the current folder does not show.

**Contract**: Three places, in this order: the run root; the same subfolder in every registered worktree, detached ones included; the trees of the local branches `agent-smith/<id>` and `agent-smith/<id>-baseline`. The tree check always runs, also when a worktree is registered for the branch, because Git keeps the registration after someone deletes the folder by hand. The scan does not reuse `savedRunCandidates`, which skips detached worktrees and other chains. The branch that the setup is about to use gets the same tree check, which covers a custom prefix. The check runs before the opt-out of isolation. It creates no branch, worktree, exclude line or setup file. An interrupted old setup without `meta.json` and `run.jsonl` is not a run: its source folder is still complete, so the new setup may start. There is one exception. With a custom prefix the old and the new setup use the same branch, and the new version would not see the old marker file and would skip the copy of the change folder. So the setup stops when `agent-smith-setup-<branch>.pending` exists for the branch it is about to use, and the message says to finish that setup with the last 1.x release.

Two known limits, also stated in the upgrade section: an old branch that exists only on the remote is not found (1.x does not find it either), and an old custom prefix that is missing in the new policy file is not searched when its worktree is gone.

#### 4. Tests

**File**: `shared/test/prepare-run-cases.mjs`, `run-state-cases.mjs`, `open-pr-cases.mjs`, `pr-comment-cases.mjs`, `tools/test/both-skills.test.mjs`, `tools/test/one-chain.test.mjs`

**Intent**: Cover both chains, the other chain's root, each of the three places, a registered worktree whose folder is gone, a detached worktree, a `-baseline` branch, a custom prefix, an interrupted old setup with the default and with a custom prefix, a damaged `meta.json`, a project in a subfolder, and an archived old run that must not stop a new change.

### Success Criteria:

#### Automated Verification:

- The tests of the changed files pass
- For each command and each place, the message names the path, and files, refs, branches and worktrees are the same before and after
- A project with an old run and an old policy file gets the message about the run

---

## Phase 4: Public names

### Overview

The skills, the commands, the manifests and the catalog get their final names. The first commit only moves the folders.

### Changes Required:

#### 1. Skill folders

**File**: `skills/10x-pipeline/` to `skills/10x-orchestrate/` and `skills/openspec-pipeline/` to `skills/openspec-orchestrate/` (`git mv`, 129 files)

**Intent**: The folder and the frontmatter `name` equal the command.

**Contract**: One commit with `git mv` and the paths that must change with it: `shared/scripts/chains.mjs:11-12`, the `@openspec-pipeline/prompts/…` references in `skills/openspec-pipeline/policy.json:12-28` and any `@10x-pipeline/…` reference in `skills/10x-pipeline/policy.json`, imports in tests, `tools/live-kpi.mjs:5,7`, `tools/test-shards.mjs:10`, the keys of `tools/test-durations.json`, the two `skill` values in `tools/build-plugins.mjs:12,17` with its `rename()` and `oldName`, the folder names in `tools/test/chain-boundary.test.mjs` and `shared/test/chains.mjs:5`, and names built from the chain id such as `` `${chain}-pipeline` `` in `shared/test/skill-loop.test.mjs`, the comment tests and `tools/live-kpi-run.mjs:239`. The build and the tests pass at this commit.

#### 2. Forwarders

**File**: `skills/10x-pipeline/scripts/route.mjs`, `claude-capture.mjs`, `pr-comment.mjs`, `skills/10x-pipeline/test/forwarders.test.mjs`; reference in `shared/test/step-guard.test.mjs:84`

**Intent**: Remove them. A run in progress stays on the old plugin, so nobody needs the old paths.

#### 3. Commands and descriptions

**File**: frontmatter and text of both `SKILL.md` files, `shared/scripts/plugin-identity.mjs`, `skills/10x-pipeline/scripts/flow.mjs:307`, `skills/openspec-pipeline/scripts/openspec.mjs:198,203`, `agents/score.md:3,7`, `skills/10x-pipeline/policy.json:48`, `shared/rules/top.md:16`, `skills/10x-pipeline/prompts/README.md`, `skills/10x-pipeline/rules/README.md`, `skills/openspec-pipeline/prompts/README.md`, the `README.md` of the four test folders

**Intent**: Messages and texts name the bare command `/10x-orchestrate` or `/openspec-orchestrate`, once row 4.9 has proved that form.

**Contract**: `pluginIdentity().command(skill)` returns `/<skill>`. If row 4.9 fails, it keeps the prefixed form and the documents show that form. The agent names in the source become `orchestrate:step` and `orchestrate:score`.

#### 4. Root manifests

**File**: `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`

**Intent**: Keep a loadable source checkout for development and tests.

**Contract**: Name `orchestrate` (D9), display name `Orchestrate (development)`. No catalog lists it. The version stays the field that release-please updates.

#### 5. Catalog on `main`

**File**: `.claude-plugin/marketplace.json`

**Intent**: Offer the two released builds and move old users.

**Contract**:

```json
{
  "name": "10x-orchestrate",
  "renames": { "agent-smith": "10x-orchestrate" },
  "plugins": [
    { "name": "10x-orchestrate", "description": "…",
      "source": { "source": "git-subdir", "url": "https://github.com/xycu/10x-orchestrate.git", "path": "plugins/10x-orchestrate", "ref": "plugins" } }
  ]
}
```

The second entry is `openspec-orchestrate` in the same form. `owner` and `metadata.version` stay. The URL is the name that the repository has at the merge (D5). The entry in `renames` is never removed.

#### 6. Builder and version check

**File**: `tools/build-plugins.mjs`, `tools/version-check.mjs`, `release-please-config.json`, `tools/publish-plugins.mjs` (only if its reader of the previous version needs the new catalog name)

**Intent**: The builder replaces only the two agent names and drops the preview text.

**Contract**: The catalog name is `10x-orchestrate` (D10). The replacement and the check both match `(?<![a-z0-9-])orchestrate:(step|score)`, because the plain text is also part of the final name `10x-orchestrate:step`. A test holds a file with a name that is already final. The build itself does not search for other old names: the guard of phase 6 does that in the sources, and until then `docs/REFERENCE.md` and `LICENSE`, which ship in both plugins, still hold some. `version-check.mjs` compares the root manifests with each other, and each entry of the catalog on `main` with the name and description in the builder. `package-name` becomes `10x-orchestrate`; `include-component-in-tag` stays false, so tags keep the form `vX.Y.Z`.

#### 7. Live KPI

**File**: `tools/live-kpi-run.mjs:239`

**Intent**: The prompt uses the new command.

**Contract**: `/${pluginName}:${pluginName}`. The prefixed form does not depend on other installed skills.

#### 8. Tests

**File**: the test files of `evidence/command-reach-files.md` that hold a public name, with the main edits in `tools/test/build-plugins.test.mjs`, `chain-boundary.test.mjs`, `plugin-separation.test.mjs`, `one-chain.test.mjs`, `repository-files.test.mjs`, `live-kpi*.test.mjs`, the version check test, `shared/test/plugin-identity.test.mjs`, `skill-loop.test.mjs` and `skills/*/test/*skill*.test.mjs`

### Success Criteria:

#### Automated Verification:

- The tests of the changed files pass
- `node tools/version-check.mjs` passes
- `node tools/build-plugins.mjs <empty folder> --with-tests` passes, and the tests pass from each built copy
- The first commit of the phase shows the moved files as renames
- `claude plugin validate` accepts the catalog on `main` and the built one
- For the same inputs, the actions of a scratch run of each chain equal those of the last 1.x release in step order, model, effort and limits

#### Manual Verification:

- In a scratch repository with its own `CLAUDE_CONFIG_DIR`, a user of the last 1.x release becomes a user of `10x-orchestrate` with one marketplace update, and can install `openspec-orchestrate`
- In a scratch `CODEX_HOME`, the Codex commands of the upgrade section install both plugins
- With both built plugins loaded through `--plugin-dir` in one fresh, signed-in session, `/10x-orchestrate` and `/openspec-orchestrate` start without a prefix

**Implementation Note**: An agent can prove rows 4.7 and 4.8 with the setup of `evidence/command-marketplace-rename.md`. Row 4.9 needs a session with model access. Do it after items 1, 4 and 6 and before item 3, which depends on its result. It never uses the user's installed plugins.

---

## Phase 5: Each test runs once

### Overview

The repository job of the CI runs only the repository tests. The shared and skill tests run from the built copies.

### Changes Required:

#### 1. Guards over the whole repository

**File**: new test files in `tools/test/`, from `skills/10x-orchestrate/test/no-recursive-delete.test.mjs` (the scan of all folders and the rules about `skills/*/SKILL.md`), `open-pr.test.mjs:721` (no `gh` and no push in the router and chain modules), `pr-comment.test.mjs:526` (no `gh` in the scripts), `rules.test.mjs:83,95` and `rule-levels.test.mjs:172` (form and placeholders of all prompts and rules), `plan-rows.test.mjs:131` (archived plans)

**Intent**: These tests search the whole repository. In a built copy the same title passes while it sees one chain and no `tools/`, `.github/`, ADRs or `AGENTS.md`, or it skips itself. They move before anything is removed from the CI.

**Contract**: The part that searches the repository moves to `tools/test/`. Unit cases of the detectors stay where they are or move with them, but are not copied. `AGENTS.md` names the new path of the delete guard, and the test index gets the rows.

#### 2. Test selection

**File**: `tools/test-shards.mjs:10`, `.github/workflows/ci.yml` (jobs `test` and `plugins` and the header comments), `tools/test/test-shards.test.mjs`, `test-durations.test.mjs`, `ci-runner.test.mjs:135`

**Intent**: Remove about 2,500 of about 2,700 seconds from the job `test`.

**Contract**: `discoverTests()` keeps the full list, so `test-durations.json` keeps its keys and their check. Only the command line filters: without `--root` it selects `tools/test/*.test.mjs`, with `--root` the shared and skill tests of that copy. The job `test` goes from six shards to two; its version check stays. The comments about expected skips move to the job where the tests run.

#### 3. Proof that no test is lost

**File**: `context/changes/orchestrate-rename/evidence/` (new file)

**Intent**: Compare the tests of the CI before and after.

**Contract**: Every test that passed in the job `test` before still passes in `test` or in one of the copies, or the file names it with a reason. A skip does not count as a pass. The forwarder tests are the only expected removals. Titles cannot show a smaller search, so the file also lists every shared and skill test that searches folders or reads the repository root, with what it covers in a copy.

### Success Criteria:

#### Automated Verification:

- The tests of the shard script pass, and `node tools/workflow-pins.mjs` passes
- The comparison of titles and results, and the list of tests that search folders, are recorded and show no unexplained loss

#### Manual Verification:

- After the push, the CI is green and every job stays under its 15-minute limit

---

## Phase 6: Documents, records and guard

### Overview

The documents describe only the new names and tell old users how to upgrade. A test keeps the old name out.

### Changes Required:

#### 1. User documents

**File**: `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `LICENSE`, `.github/ISSUE_TEMPLATE/bug_report.yml`, `config.yml`, `feature_request.yml`, `.github/pull_request_template.md`, `assets/agent-smith.jpg.webp` (D6)

**Intent**: Install and use instructions for two plugins, new URLs, no film image.

**Contract**: `README.md` gets the section "Upgrading from agent-smith" with these steps:

1. Finish or archive open runs with the last 1.x release. Version 2 stops on them.
2. Claude Code: run `claude plugin marketplace update agent-smith`. The marketplace keeps its local name. For the OpenSpec chain, also run `claude plugin install openspec-orchestrate@agent-smith`.
3. Codex: run `codex plugin remove agent-smith@agent-smith`, `codex plugin marketplace remove agent-smith`, `codex plugin marketplace add xycu/10x-orchestrate` and `codex plugin add <plugin>@10x-orchestrate`.
4. Move the keys of `context/foundation/agent-smith-policy.json` to the new file or files and remove the old one. Commit the move. Change references of the form `@10x-pipeline/…` and `@openspec-pipeline/…`, and a custom `isolation.rollback.ref` under `refs/agent-smith/`.
5. Replace `/agent-smith:10x-pipeline` and `/agent-smith:openspec-pipeline` in scripts and schedules.
6. To finish an old run after the update: check out the tag of the last 1.x release and start Claude Code with `claude --plugin-dir <checkout>`. On Codex, add the marketplace with `--ref <tag>`.

#### 2. Agent and reference documents

**File**: `AGENTS.md`, `docs/REFERENCE.md`, `openspec/config.yaml`, `openspec/specs/openspec-project-config/spec.md` (only if it holds an old name), `.codex/config.toml:5,7,10`

**Intent**: New paths, commands, policy files and layout. The hard rules name `orchestrate/run.jsonl`.

**Contract**: `AGENTS.md` stays under the limit of `tools/test/agents-md-size.test.mjs`; it has 102 bytes left today, so the new text must replace old text. The `10xDevs` marker sections of installed toolkits are not touched.

#### 3. Project documents

**File**: `context/foundation/agent-smith-policy.json` to `context/foundation/orchestrate-policy.json` (`git mv`), `context/foundation/prd.md`, `roadmap.md`, `lessons.md`, `shape-notes.md`, `stack-assessment.md`, `health-check.md`, `context/changes/WAVES.md`

**Intent**: Update the present-tense statements. Dated history stays. This repository has both chains, so `openspec/orchestrate-policy.json` gets the same keys (D2); otherwise the OpenSpec chain would lose its limits silently.

#### 4. Decision records

**File**: `docs/ADR/ADR-026-shared-core-and-chain-interface.md` (Amendment 4), `docs/ADR/README.md`, and one dated pointer each in `ADR-008` (catalog, package name), `ADR-010` (names, old-run halt), `ADR-013` (policy file, skill name), `ADR-017` (markers, prefix), `ADR-021` (co-author, D3) and `ADR-003` (folder of `--report`)

**Intent**: Amendment 4 holds the table of names, the migration rules, the policy files, the catalog, the development identity and the rejected alternatives.

**Contract**: The text of the older decisions stays, including the rule lines that `tools/test/repository-files.test.mjs` compares word by word. Rules use the form of ADR-004.

#### 5. Guard

**File**: `tools/test/old-names.test.mjs` (new), its row in `skills/10x-orchestrate/test/README.md`

**Intent**: Fail when an old name appears outside the allowed list.

**Contract**: It scans the tracked files for `agent-smith`, `AGENT_SMITH`, `Agent Smith`, `10x-pipeline`, `openspec-pipeline` and `}-pipeline`. The list gives a reason for each allowed file. In `README.md` and `docs/REFERENCE.md` it allows only the lines of the upgrade section. In code it allows only the named lines. An entry that no longer matches also fails.

### Success Criteria:

#### Automated Verification:

- `node --test tools/test/*.test.mjs` passes, including the guard and the size of `AGENTS.md`
- The tests of the shared rules and skill texts pass from both built copies

#### Manual Verification:

- The CI of the pull request is green on its last commit

---

## Phase 7: Owner steps and release

### Overview

The owner renames the repository, merges and releases. An agent prepares and checks, but does not merge, rename or tag.

### Changes Required:

#### 1. Pull request

**Intent**: The title starts with `feat!:`, which gives version 2.0.0. The body and the squash commit hold a `BREAKING CHANGE:` footer with a short form of the upgrade section, so it reaches the changelog and the GitHub Release.

#### 2. Release window

**Contract**: The order is: no open release pull request; rename the repository; check the redirect; merge; wait for the green CI; merge the release pull request; check the branch `plugins`. Between the two merges, `main` serves the builds of the last 1.x release under the new plugin names. They work, but the documents already describe the new commands, so the two merges belong in one sitting. Never create a new repository with the old name, because that ends the redirect.

### Success Criteria:

#### Manual Verification:

- The owner has renamed the GitHub repository to `10x-orchestrate`, and the old URL still leads to it for the web, `git fetch` and the marketplace commands
- The owner has merged the pull request and then the release pull request
- The branch `plugins` holds the build of the new tag, with version 2.0.0 in both plugins and in its catalog
- In a fresh Claude Code session with the released plugins, both bare commands start
- A real installation of the last 1.x release upgrades from GitHub on Claude Code and on Codex as the README says
- One real run of each chain reaches its pull request with the released plugins

---

## Testing Strategy

### Unit Tests:

- Archive readers with an old folder, a new folder and both
- Policy path per chain, leftover file in each of the five readers
- Old run in each place, for each command and each chain
- Guard on both ref folders, stale grants with both prefixes

### Integration Tests:

- A run of each chain from its built copy, with only its own skill
- Equality of routing with the last 1.x release for the same inputs (row 4.6)
- The test comparison of phase 5

### Manual Testing Steps:

1. Repeat the marketplace probe with the real catalog (rows 4.7 and 4.8).
2. Start both bare commands in a fresh session before the merge (row 4.9) and again after the release (row 7.4). The probe of 2026-12-25 could not prove this form.

## Performance Considerations

The CI job `test` drops from about 2,700 to about 230 seconds of test time. The old-run check in the setup reads one small path per registered worktree and at most three branch trees.

## Migration Notes

- **Users:** the upgrade section above. Nothing is migrated automatically, and no custom limit is dropped silently.
- **This repository:** `first-attempt-drop-unmeasured` stays on its pinned plugin (D7). Local refs under `refs/agent-smith/`, old branches and old worktrees stay.
- **Parallel work:** no other change may be open on the same files. Before phase 1, merge or park the others, then check the line numbers of this plan again.
- **Rollback before the release:** revert the squash commit. The branch `plugins` still holds the last 1.x release.
- **Rollback after the release:** revert on `main` and release a higher version. Users on Claude Code have already moved to the new plugin names, so prefer a fix forward. The branch `plugins` only gets new commits, never force. Runs started with 2.0.0 cannot be read by 1.x.

## References

- Issue 323: https://github.com/xycu/agent-smith/issues/323
- Related research: `context/changes/orchestrate-rename/research.md`
- Probe: `context/changes/orchestrate-rename/evidence/command-marketplace-rename.md`
- File list: `context/changes/orchestrate-rename/evidence/command-reach-files.md`
- Earlier stages: `context/archive/2026-12-23-two-plugins/plan.md`, `context/archive/2026-12-23-plugin-identity/plan.md`, `context/archive/2026-12-22-chain-interface/plan.md`, `context/archive/2026-12-22-split-orchestrate-plugins/plan.md`
- `docs/ADR/ADR-026-shared-core-and-chain-interface.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Neutral runtime names

#### Automated

- [x] 1.1 The tests of the changed files pass — e668bf3e
- [x] 1.2 Old archives work in `verify-archive`, `compare` and archived-name ownership — e668bf3e
- [x] 1.3 The search for `agent-smith/` in the scripts shows only allowed places and the policy path — e668bf3e

### Phase 2: One policy file per chain

#### Automated

- [x] 2.1 The tests of the changed files pass — f22b0aeb
- [x] 2.2 A leftover old policy file stops every reader and changes nothing — f22b0aeb
- [x] 2.3 An OpenSpec run completes without `context/` and with its own policy file — f22b0aeb
- [x] 2.4 An override of one chain does not change the other chain — f22b0aeb

### Phase 3: Stop on unfinished old runs

#### Automated

- [x] 3.1 The tests of the changed files pass — fc5ff87c
- [x] 3.2 Every command and place stops with the path and changes nothing — fc5ff87c
- [x] 3.3 With an old run and an old policy file, the message about the run comes first — fc5ff87c

### Phase 4: Public names

#### Automated

- [x] 4.1 The tests of the changed files pass — a72e47dd
- [x] 4.2 The version check passes — a72e47dd
- [x] 4.3 The build passes and the tests pass from each built copy — a72e47dd
- [x] 4.4 The first commit of the phase shows the moved files as renames — f9fa4c84
- [x] 4.5 `claude plugin validate` accepts both catalogs — a72e47dd
- [x] 4.6 Routing equals the last 1.x release for the same inputs on both chains — a72e47dd

#### Manual

- [x] 4.7 A scratch Claude Code user of 1.x moves with one marketplace update and installs the second plugin — a72e47dd
- [x] 4.8 The Codex upgrade commands install both plugins in a scratch home — a72e47dd
- [x] 4.9 Both bare commands start in a fresh signed-in session with the built plugins — aa9a4b85

### Phase 5: Each test runs once

#### Automated

- [x] 5.1 The tests of the shard script and the workflow pin check pass — 3037264b
- [x] 5.2 The comparison of tests and the list of searching tests show no unexplained loss — 3037264b

#### Manual

- [x] 5.3 The CI is green after the push and every job stays under 15 minutes — aa9a4b85

### Phase 6: Documents, records and guard

#### Automated

- [x] 6.1 The tools tests pass, including the guard and the size of `AGENTS.md` — 62e9fa4d
- [x] 6.2 The rule and skill text tests pass from both built copies — 62e9fa4d

#### Manual

- [x] 6.3 The CI of the pull request is green on its last commit — aa9a4b85

### Phase 7: Owner steps and release

#### Manual

- [ ] 7.1 The owner has renamed the GitHub repository and the old URL redirects
- [ ] 7.2 The owner has merged the pull request and the release pull request
- [ ] 7.3 The branch `plugins` holds the 2.0.0 build of both plugins
- [ ] 7.4 Both bare commands start with the released plugins
- [ ] 7.5 A real 1.x installation upgrades from GitHub on Claude Code and Codex
- [ ] 7.6 One real run of each chain reaches its pull request with the released plugins
