# Row 2.2: live native Claude Desktop run records Claude token figures

Date: 2026-12-01. Tested revision: plugin 1.19.0 (contains #298). Chain: 10x. Run: `test-suite-trim-and-gaps`, steps 1, 3, 5, 6, 7.

**Result: proven.** Checked on 2026-12-01 by the owner's session from the archived run of `test-suite-trim-and-gaps` (PR #317, `main` at `a29d444a`).

## Why this run qualifies

`unproven.md` names the gap left by the implementing run: that session loaded the plugin cache 1.18.0, which did not hold this change. The `test-suite-trim-and-gaps` run closes the gap:

- Its `meta.json` records `provenance.plugin = "1.19.0"`. This change shipped in 1.18.2 (#298), so 1.19.0 contains it.
- It ran in a fresh Claude Desktop session, with `providerMode` `split`. The Claude steps were native Agent steps with a numbered `invocation`.
- Every Claude record carries the version read from the transcript records (`2.1.330`), not the CLI version (`2.1.325`).

## Records

Source: `context/archive/2026-11-19-test-suite-trim-and-gaps/agent-smith/run.jsonl`. Every Claude step has `source: claude-transcript` and `status: transcript`. All share session `fa5a4abb-49ce-41c8-b475-e65180ceb544`.

| Step | Name | Model | hostVersion | agentId | totalTokens |
| --- | --- | --- | --- | --- | --- |
| 1 | score | haiku | 2.1.330 | ae8d181fecfff0ac9 | 202,488 |
| 3 | plan-review | sonnet | 2.1.330 | a29a1f068d3164c68 | 2,105,890 |
| 5 | manual-verify | sonnet | 2.1.330 | af2035ec0e8553ec0 | 306,387 |
| 6 | manual-verify | sonnet | 2.1.330 | a09c8586167875838 | 307,788 |
| 7 | impl-review | sonnet | 2.1.330 | a323994773a037c10 | 2,357,840 |

That is 5,280,393 Claude tokens across the 5 steps. Before this change, no Claude step in any recorded run had a token figure (see `frame.md`).
