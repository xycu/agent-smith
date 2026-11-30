Row 3.5: host discovery as an acceptable reading of the same-config rule (docs/ADR/ADR-024-openai-codex-support.md, Amendment 2026-11-30).

Quoted text checked:
- Decision: "Skill discovery runs on the host before the sandboxed Git proof, with the action's profile, cwd the run root and the same `codexChildEnv()` as `exec`."
- Residual risk: "The same-config rule, 'the probe proves exactly what `exec` receives', is about permissions, and discovery never depended on the filesystem grant. It depends on config, profile, cwd and `CODEX_HOME`, which the host call shares with `exec`, and `exec` itself discovers skills on the host. Only the Git proof proves permission parity."
- Decision: "The Git proof is unchanged and gets the same argv as `exec`."
- Context: in-sandbox discovery fails on Linux (CODEX_HOME read-only, nested bubblewrap exit 1), runs 46448866589 and 46449119264.

Reasoning: the rule concerns permission parity. Host discovery uses the same profile, cwd and env as exec, and exec itself discovers on the host, so discovery matches what exec receives better than the sandboxed variant did. The permission-bearing proof (Git) stays sandboxed with exec's argv. Rejected options (b) and (c) are named with reasons; the "unverifiable probe launches no model" rule is kept. The reading is consistent and the residual risk is stated. Judged acceptable by the agent on the text; the owner can still overrule at PR review.
