# ADR-016: No recursive or forced directory delete; list, check, delete one by one, then rmdir

- **Status:** Accepted (implemented by the unattended `no-recursive-delete` run), as amended for shared rules and scoped Claude enforcement. [Cleanup helper](../../shared/scripts/remove-tree.mjs) · [Repository guard](../../tools/test/no-recursive-delete.test.mjs)
- **Date:** 2026-11-09
- **Deciders:** the repository owner (the request in `change.md`, 2026-11-09); unattended implementation run of change `no-recursive-delete` for the readings marked A1 to A5 below
- **Origin:** change `no-recursive-delete` (`context/changes/no-recursive-delete/change.md` and `plan.md`)

## Context

- The owner asked that nothing in this repository delete with `rm -rf`: list the files, check the list, then delete them one by one, because reasonable people block `rm -rf` in their harness (`change.md`, "Notes").
- A pipeline step runs unattended. A subagent whose delete command the harness blocks cannot ask anyone, so the step stalls or fails, and the run spends an attempt on it.
- No prompt, skill or doc named a recursive delete, but none said how to remove a directory either. `manual-verify.md` tells the subagent to make a scratch directory with `mktemp -d` and says nothing about removing it, and both `SKILL.md` files tell the user to "remove or stash" the stale main-checkout copy of the change folder with no method.
- Code and tests removed about 30 trees with `fs.rmSync(dir, { recursive: true, force: true })`, one of them in `skills/10x-pipeline/scripts/pr-comment.mjs`.

## Decision

One procedure for every directory delete, in prose and in code, and one helper that implements it in Node. Rules, written as scenarios (the form of ADR-004):

### Text agents follow

**GIVEN** a subagent deletes a directory and its contents **WHEN** it picks the command **THEN** it **MUST NOT** use `rm` with a recursive flag, `rimraf`, `find ... -delete`, or `fs.rm`/`fs.rmSync` with `recursive: true`.

**GIVEN** a subagent must remove a directory **WHEN** it deletes it **THEN** it **MUST** list the files, check that the list holds only what it meant to remove, delete the files one by one and then `rmdir` the empty directories, deepest first.

**GIVEN** the router returns a prompt **WHEN** it appends `prompts.suffix` **THEN** the prompt **MUST** carry both rules above, so every template, the `os-` templates and the `archive` prompt included, gets them (A3).

Amendment (change `proper-structure-of-rules`): both rules now live in the always-true file `skills/10x-pipeline/rules/top.md` (ADR-023), which the router appends after `prompts.suffix` to every prompt; the prompt still carries them, and a suffix override no longer removes them.

**GIVEN** `manual-verify` made a scratch directory with `mktemp -d` **WHEN** it removes it before the step ends **THEN** it **MUST** follow the same procedure.

**GIVEN** the orchestrator tells the user to remove the stale main-checkout copy of the change folder **WHEN** it names the method **THEN** it **MUST** name the file-by-file procedure and no recursive delete.

### Code and tests

**GIVEN** code or a test in this repository removes a directory tree **WHEN** it deletes **THEN** it **MUST** call `removeTree` from `skills/10x-pipeline/scripts/remove-tree.mjs` (A1).

**GIVEN** `removeTree(target)` runs **WHEN** the target is a directory **THEN** it **MUST** list every entry with `lstat`, check that each lies inside the target, unlink the files one by one and `rmdir` the directories from the deepest up, never following a symlink (A4).

**GIVEN** `removeTree(target)` runs **WHEN** the target is empty, the filesystem root, the home directory, the current working directory or an ancestor of either **THEN** it **MUST** throw before it deletes anything.

**GIVEN** the guard test `skills/10x-pipeline/test/no-recursive-delete.test.mjs` runs **WHEN** a scanned file holds a banned form, or a place that must carry the rule lost it **THEN** it **MUST** fail (A2, A5).

## Consequences

- A subagent that follows the suffix never runs a command a harness that blocks `rm -rf` would stop, so the step does not stall on it.
- Every prompt changes through the suffix, so a run in flight at upgrade time records `provenance.drift` for `prompts` at its next `next` call. Routing is unchanged.
- `helpers.mjs` changes beyond `writeOverride` in `cleanupAll` only: it calls `removeTree` for every scratch folder, goes on past a folder it cannot remove and then throws one `AggregateError` that names each folder left behind.
- `removeTree` walks and unlinks entry by entry. The scratch trees of the suite are small, so its cost is noise next to the suite's own time.
- Original enforcement used prompt rules and a source guard test. The amendment below adds scoped direct-shell enforcement in supported Claude hosts.

## Alternatives

- Exempt the tests and keep `fs.rmSync` with `recursive: true` there. Rejected: the owner named tests and code, and a ban with 30 exemptions cannot be checked by a test.
- A harness hook was rejected under the original agent-frontmatter interpretation. Plugin-level hooks are supported inside subagents, as the amendment below records.
- Leave it as a convention in `AGENTS.md`. Rejected: a convention with no prompt rule never reaches a subagent, and one with no test drifts back.

## Assumptions (unattended readings, for the owner to confirm)

- A1: `fs.rmSync` with `recursive: true` in test cleanup counts as a recursive delete, because the request names tests and code and the score step listed it as the open unknown.
- A2: the banned forms are `rm` with `-r`, `-R`, `-rf`, `-fr` or `--recursive`, `rimraf`, `shutil.rmtree`, `find ... -delete`, and `fs.rm`, `fs.rmSync`, `fs.rmdir`, `fs.rmdirSync` and their `fs.promises` forms with `recursive: true`. `find -delete` is in because it deletes a tree without a list to check.
- A3: the rule lives in `prompts.suffix`, not in `worktree.md`, because `worktree.md` opens only the prompts of an isolated run and a run that is not isolated can hit the same block.
- A4: the helper unlinks a symlink and leaves its target, ignores a path that does not exist and refuses the paths named above. It is the Node form of the procedure, not a way around it.
- A5: the guard scans `skills/`, `agents/`, `docs/`, `tools/`, `README.md` and `AGENTS.md`. `context/` and `openspec/` hold run state and archives, and `.claude/worktrees/` holds other checkouts.

## Original coverage limits

The following list records the original source guard. The amendment below records current scoped runtime enforcement and the added hook scan.

- What a subagent actually runs: the router cannot read it.
- Shell scripts and tools outside this repository.
- Options passed to a delete call through a variable, such as `fs.rmSync(dir, opts)`: the guard reads the call's own argument text.
- Files outside the guard's scope or extensions, such as `.github/` workflows.

## Amendment 1 — Scoped direct-shell enforcement (2026-11-15)

The shared `rules/top.md` prohibition includes recursive `fs.rmdir` and `fs.rmdirSync` forms alongside recursive shell and other Node deletion forms. Code and tests use `removeTree` for inspected file-by-file cleanup. Source scanning now reaches root `hooks/` JSON.

The plugin-level Bash hook scopes enforcement to identity-bearing `agent-smith:step` calls and forbids recognized direct recursive rm and find deletion forms. Literal quotes and common shell separators receive payload regression coverage. Single-file unlink and empty-directory removal follow the inspected cleanup procedure. The hook performs only input parsing and decision output.

Interpreter internals, helpers, dynamic shell construction, filesystem tools and MCP/API actions rely on semantic rules and host controls. OpenAI children and custom Claude agent mappings use their existing host controls. Disabled hooks and unsupported identity schemas have no runtime guarantee. The plugin supports 2.1.292+, and fail-closed hook handling requires 2.1.295+. Older-host runtime enforcement is unverified. Live identity and blocking acceptance remains open in row 2.6. [Guard plan, Manual rows 2.6–2.7](../../context/archive/2026-11-13-step-subagent-git-guard/plan.md#progress) · [S-18 effective protection](../../context/foundation/roadmap.md#s-18-effective-step-protection-in-the-supported-environment) [Hooks](https://code.claude.com/docs/en/hooks)

## Note of 2026-12-26 — Place of the guard

The repository scan is now `tools/test/no-recursive-delete.test.mjs`, and the tests of `removeTree` are in `skills/10x-orchestrate/test/remove-tree.test.mjs`. The ban is unchanged. [ADR-026, Amendment 4](ADR-026-shared-core-and-chain-interface.md#amendment-4--public-names-and-migration-2026-12-26)
