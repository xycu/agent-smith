---
change_id: claude-capture-headless
title: Headless print mode for the Claude capture launcher
status: archived
created: 2026-12-25
updated: 2026-12-26
archived_at: 2026-12-26T01:22:58Z
---

## Notes

Give `shared/scripts/claude-capture.mjs` a headless print mode, so an unattended `claude -p` run can record verified `claude-native` token figures that `compare` accepts.

Gap confirmed on `5794dd0f` (2026-12-25):

- `node shared/scripts/claude-capture.mjs -p "hello"` exits 2 with "Start capture without arguments to reserve a fresh interactive Claude session." The argument check is in the entry point, and `execClaude` passes only `--plugin-dir` and `--session-id`.
- Without the launcher, `claude -p` has no capture binding, so only transcript mode can produce a figure. That evidence is `status: "transcript"`, `source: "claude-transcript"`.
- `comparePair` in `shared/scripts/route.mjs` (near line 513) adds the reason `transcript-usage-scope` for such figures. `comparable` is then false and `dropPercent` is null. This is intended and must stay.

Constraints:

- Keep every existing refusal (conflicting telemetry settings, managed policy, proxies, nesting inside Claude Code, unqualified version) and the fail-closed behavior, in both modes.
- Do not loosen `compare` to accept transcript figures.
- Any supplied argument that could replace the reserved session, the plugin directory or the checked settings must be refused, not passed through.
- Keep the change small and out of unrelated router files. Stage 3 of issue #323 renames things across the same scripts and starts after this merges.
- Do not edit the plan of `first-attempt-drop-unmeasured`. Its draft `evidence/cohort-preregistration-draft.md` (section 2, option b, and section 6) is the consumer of this mode. Its paths predate the move to `shared/`.
- `docs/REFERENCE.md` describes the mode, including the known headless limit that `claude -p` may exit when the orchestrator ends its turn.
- Tests use the fake `claude` executable of `shared/test/claude-capture.test.mjs`. A real paid `claude -p` proof is a manual row, and the owner is asked before it runs.
