# Archive SHA repoint

## 2026-12-01

- Target: `origin/main` (resolved with `git ls-remote --symref origin HEAD`), snapshot `a29d444ae99d17b78211a32742cc8fa2af3d8458`.
- Integration commit: `ed8087c8` "fix(claude-usage-host-version-mismatch): Claude token counts lost when the orchestrator passes a mismatched host version (#298)".
- PR: https://github.com/xycu/agent-smith/pull/298 (MERGED, base `main`). Its commit list includes `da08e6f3` and `1f4dea6f`.
- Evidence: `git diff 1f4dea6f ed8087c8 -- skills docs` is empty, so the squash holds the phase 1 and phase 2 implementation. `ed8087c8` is an ancestor of the target snapshot.
- Decision: the owner chose "Update and archive" on 2026-12-01.

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | da08e6f3 (da08e6f3cb3028597f810b06ed62a8850716d859) | ed8087c8 |
| 1.2 | da08e6f3 (da08e6f3cb3028597f810b06ed62a8850716d859) | ed8087c8 |
| 2.1 | 1f4dea6f (1f4dea6fa17c94c3f459b15c40f07a500441efe6) | ed8087c8 |

Rows repointed: 3.
