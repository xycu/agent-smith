# Judgment for row 3.6 (judged by the unattended manual-verify step, not by the owner)

Text checked: the 24 rows of coverage.md marked "10x only", with these reasons:

- churn 3-11, 16, 21, 22: "10x only — plan paths or plan-based rigor"
- compare 38, 39, 40, 56, 69: "10x only — baseline-policy.json"
- isolation 94: "10x only — change.md prerequisite"
- rollback 105, 117: "replan after plan review", "replan"; 111: "implement retry"; 114, 115: "review freshness"; 116: "TDD step"

Plan rule: "A case is 10x only when it needs a 10x step (`plan`, `plan-review`, `implement`, `tdd`, replan), a plan file with its paths, or `baseline-policy.json`."

Reasoning, from the test bodies in skills/10x-pipeline/test/{churn,compare,isolation,rollback}.test.mjs:

- churn: each case reads paths from plan.md or asserts plan-review or implement. The OpenSpec chain has no plan for the router to measure.
- compare: each case reads or copies skills/10x-pipeline/baseline-policy.json.
- rollback: each case drives plan, plan-review, implement, tdd or plan-replan and reads plan.md or reviews/plan-review.md. The OpenSpec steps are os-propose, os-apply, os-verify and os-archive, so it has no plan review, TDD or replan. A failed os-apply rollback has its own case in openspec-isolation.test.mjs.
- isolation 94: asserts the missing change.md halt. change.md is not one of the three criteria in the rule; the plan's starting-point table names this case as 10x only, and openspec-chain.test.mjs has its own case "init --chain openspec halts on a missing change folder and creates no agent-smith folder".

Verdict: agree with all 24.

Run of the 10x-only cases: `node --test --test-concurrency=2 skills/10x-pipeline/test/{churn,compare,isolation,rollback}.test.mjs` gave tests 24, pass 24, fail 0.

Owner's confirmation, 2026-12-24: the owner agreed with the 24 cases marked "10x only", after they were listed with their reasons.
