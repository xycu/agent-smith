// Runs the same scripted runs through one source tree and prints every routing decision.
import path from "node:path"; import fs from "node:fs"; import { pathToFileURL } from "node:url";
const [root, tenx, os] = process.argv.slice(2);
const load = (f) => import(pathToFileURL(path.join(root, f)));
const h = await load("shared/test/helpers.mjs");
const b = await load(`skills/${tenx}/test/budget-helpers.mjs`);
const o = await load(`skills/${os}/test/openspec-helpers.mjs`);
const { pluginPolicy } = await load("shared/scripts/state.mjs");
const clean = (v) => JSON.parse(JSON.stringify(v).replaceAll("agent-smith:", "orchestrate:").replaceAll(tenx, "10x").replaceAll(os, "openspec"));
const rows = (p) => h.readLogEntries(p).map(({ n, step, template, skill, tier, model, effort, reason, agent, provider, phase, skipped }) => ({ n, step, template, skill, tier, model, effort, reason, agent, provider, phase, skipped }));
const out = {};
const shape = (p, status) => { const s = status; return { rows: rows(p), limits: s.limits, budget: s.budget, rigor: h.readMetaFile(p).rigor, outcome: h.readMetaFile(p).outcome?.reason }; };
for (const level of ["lean", "standard", "thorough"]) for (const name of ["F-full", "F-tdd-pending", "F-rej", "F-e2e"]) {
  const w = b.walkFixture(name, level); out[`10x ${level} ${name}`] = shape(w.project, b.statusOf(w.project));
}
for (const level of ["lean", "standard", "thorough"]) for (const [name, script] of Object.entries({
  pass: ["PASS"], fixes: ["FAIL", "FAIL", "PASS"], spent: ["FAIL", "FAIL", "FAIL", "FAIL", "FAIL", "FAIL"], failedStep: ["failed", "FAIL", "PASS"] })) {
  const p = o.makeOpenspecProject(); const verdicts = [...script];
  let a = h.run(p, ["init", "demo", "--goal", "Add a retry counter", "--chain", "openspec", "--rigor", level]).json;
  let failed = false;
  for (let i = 0; a.action === "run" && i < 40; i++) {
    let result = { status: "done", note: "ok" };
    if (a.step === "os-propose") o.writeArtifacts(p, { proposal: true, specs: 1, tasks: { done: 0, open: 2 } });
    else if (a.step === "os-apply" && verdicts[0] === "failed") { verdicts.shift(); result = { status: "failed", note: "fixture" }; }
    else if (a.step === "os-apply") o.writeArtifacts(p, { tasks: { done: 2, open: 0 } });
    else { const v = verdicts.shift(); o.writeVerify(p, v === "PASS" ? "Verdict: PASS\nCritical: 0\nWarnings: 0\n\n## Critical\n\n## Warnings\n" : "Verdict: FAIL\nCritical: 1\nWarnings: 0\n\n## Critical\n\n- broken\n\n## Warnings\n"); }
    h.writeResult(p, result); a = h.run(p, ["next", "demo"]).json;
  }
  out[`openspec ${level} ${name}`] = { ...shape(p, h.run(p, ["status", "demo"]).json), end: a.action, endReason: a.reason };
}
const policy = pluginPolicy(); delete policy.prompts;
out.policy = policy;
process.stdout.write(JSON.stringify(clean(out), null, 1) + "\n");
h.cleanupAll();
