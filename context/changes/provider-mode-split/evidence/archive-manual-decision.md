# Archive decision with unresolved Manual rows

This note is the approval record that ADR-014 (Amendment 1) requires before a change is archived with unresolved checks.

- **Approval (exact words):** The question was "Do you approve archiving `codex-preflight-linux-grants`, `provider-mode-split` and `run-root-cross-worktree-writes` on a local branch, with the approval notes, without pushing?" and the answer was "I approve the two."
- **Date:** 2026-12-17
- **Role:** repository owner
- **Reference:** no permalink (chat approval)

The approval authorizes deferring the proof of the row below. It does not prove it. The original `plan.md` row, its title and its evidence files stay as they were, and no SHA suffix was repointed.

| Progress ID | Unresolved category | Reason | Follow-up destination |
| --- | --- | --- | --- |
| 3.2 | `manualPending` | The row needs fresh authenticated top-level Claude Code and Codex sessions for all six host and mode combinations on both chains. Only six local runner fixtures passed (see `evidence/test-3.2-local-runner.txt`). The owner deferred the row on 2026-11-24 (see `evidence/deferred-manual-rows.md` and `evidence/unproven.md`). | Repository owner, roadmap slice S-20 `supported-host-acceptance`, which requires three normal runs per combination. |
