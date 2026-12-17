# Archive decision with unresolved Manual rows

This note is the approval record that ADR-014 (Amendment 1) requires before a change is archived with unresolved checks.

- **Approval (exact words):** The question was "Do you approve archiving `codex-preflight-linux-grants`, `provider-mode-split` and `run-root-cross-worktree-writes` on a local branch, with the approval notes, without pushing?" and the answer was "I approve the two."
- **Date:** 2026-12-17
- **Role:** repository owner
- **Reference:** no permalink (chat approval)

The approval authorizes deferring the proof of the rows below. It does not prove them. The original `plan.md` row, its title and its evidence files stay as they were, and no SHA suffix was repointed.

| Progress ID | Unresolved category | Reason | Follow-up destination |
| --- | --- | --- | --- |
| 3.7 | `manualPending` | The split-mode preflight half is proved in both chains (see `evidence/judgment-3.6-hosted-preflight.md`). The other half, an OpenSpec Codex step's own `openspec ... --json` commands keeping their output, needs a Codex model launch on the hosted runner, and the OpenAI billing block prevents that launch (see `evidence/unproven.md`). | Repository owner, GitHub issue #314: after the key is replaced and `KPI_CODEX_ENABLED` is `true`, dispatch Live KPI in split mode and check the `--json` output of an OpenSpec Codex step. |
