# Archive decision with unresolved Manual rows

This note is the approval record that ADR-014 (Amendment 1) requires before a change is archived with unresolved checks.

- **Approval (exact words):** The question was "Do you approve archiving `codex-preflight-linux-grants`, `provider-mode-split` and `run-root-cross-worktree-writes` on a local branch, with the approval notes, without pushing?" and the answer was "I approve the two."
- **Date:** 2026-12-17
- **Role:** repository owner
- **Reference:** no permalink (chat approval)

The approval authorizes deferring the proof of the rows below. It does not prove them. The original `plan.md` rows, their titles and their evidence files stay as they were, and no SHA suffix was repointed.

| Progress ID | Unresolved category | Reason | Follow-up destination |
| --- | --- | --- | --- |
| 1.3 | `manualPending` | Computer Use did not approve access to Claude Desktop, and Orca reported `runtime_unavailable`. The skill contract passed locally, but a live sibling-worktree denial and the path-specific stop before `init` or dispatch were not observed (see `evidence/deferred-manual-rows.md` and `evidence/unproven.md`). | Repository owner, roadmap slice S-20 `supported-host-acceptance`. |
| 1.4 | `manualPending` | Computer Use did not approve access to Claude Desktop, and Orca reported `runtime_unavailable`. The skill contract passed locally, but a live linked-session `.claude/` denial, the owning-session guidance and the stop before `init` or dispatch were not observed. | Repository owner, roadmap slice S-20 `supported-host-acceptance`. |
| 1.5 | `manualPending` | Computer Use did not approve access to Claude Desktop, and Orca reported `runtime_unavailable`. Local tests passed for the skill contract, worktree reuse and result intake, but they could not show that an authorized Desktop session removed the probe, reused the refused run's worktree, dispatched the first step and consumed its result, or that the result-only refusal and recovery worked in Desktop. | Repository owner, roadmap slice S-20 `supported-host-acceptance`. |
