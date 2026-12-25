// Run from the candidate checkout with the baseline git archive directory and candidate root as arguments.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { cleanupAll, commitFiles, gitEnv, gitInit, readLogEntries, run, writeResult } from "../../../shared/test/helpers.mjs";
import { stampAhead } from "../../../shared/test/ahead.mjs";
import * as ten from "../../../skills/10x-pipeline/test/fixture.mjs";
import * as os from "../../../skills/openspec-pipeline/test/fixture.mjs";

const roots = process.argv.slice(2).map(dir => fs.realpathSync(dir));
assert.equal(roots.length, 2, "Usage: node parity.mjs <baseline> <candidate>");
assert.notEqual(roots[0], roots[1], "Supply distinct checkouts");
const policies = await Promise.all(roots.map(async root => {
  const { pluginPolicy } = await import(pathToFileURL(path.join(root, "shared/scripts/state.mjs")));
  const policy = pluginPolicy();
  assert.ok(policy?.steps.plan && policy.steps["os-apply"]);
  return policy;
}));
assert.deepEqual(policies[1], policies[0]);

// Every script specifies the exact template, simulated result or review verdict, and terminal action.
// No log or metadata is seeded. A neutral replay shares the original dispatch number.
const approved = ["plan", "plan-review:SOUND", "implement", "impl-review:APPROVED"];
const passed = ["os-propose", "os-apply", "os-verify:PASS"];
const scripts = [
  [ten, "lean", [...approved, "done"]],
  [ten, "standard", [
    "plan:orchestrator-error", "plan:failed", "plan", "plan-review:RETHINK", "plan-revise",
    "plan-review:REVISE", "plan-revise", "plan-review:SOUND", "implement",
    "impl-review:NEEDS ATTENTION", "fix", "impl-review:REJECTED", "fix", "impl-review:APPROVED", "done",
  ]],
  [ten, "thorough", ["research", ...approved, "archive"]],
  [os, "lean", [...passed, "done"]],
  [os, "standard", [
    "os-propose:failed", "os-propose", "os-apply", "os-verify:FAIL", "os-apply-fix",
    "os-verify:PASS WITH WARNINGS", "done",
  ]],
  [os, "thorough", [...passed, "archive"]],
  [ten, "lean", ["plan", "halt"]],
  [os, "lean", ["os-propose", "halt"]],
];

function complete(p, template, outcome) {
  if (outcome === "failed" || outcome === "orchestrator-error") {
    writeResult(p, { status: outcome, note: "simulated failure" });
    return;
  }
  switch (template) {
    case "research": {
      const file = path.join(p.changeDir, "research.md");
      fs.writeFileSync(file, "---\nstatus: complete\n---\n");
      stampAhead(file);
      break;
    }
    case "plan":
    case "plan-revise":
      ten.freshPlan(p, ten.planText());
      break;
    case "plan-review":
    case "impl-review":
      ten.freshReview(p, template, {
        verdict: outcome, findings: ["APPROVED", "SOUND"].includes(outcome) ? "0 critical, 0 warnings" : "1 critical, 0 warnings",
      });
      break;
    case "implement":
      ten.freshPlan(p, ten.planText({ done: 1 }));
      break;
    case "os-propose":
      os.writeArtifacts(p, { proposal: true, specs: 1, tasks: { open: 1 } });
      break;
    case "os-apply":
      os.writeArtifacts(p, { tasks: { done: 1 } });
      break;
    case "os-verify":
      os.writeArtifacts(p, { verify: `Verdict: ${outcome}\nCritical: ${Number(outcome === "FAIL")}\nWarnings: ${Number(outcome === "PASS WITH WARNINGS")}\n` });
      break;
    case "os-apply-fix":
    case "fix":
      break;
    default:
      assert.fail("Unexpected template " + template);
  }
  writeResult(p, { status: "done", note: "scripted output" });
}

function replay(root, fixture, rigor, sequence) {
  const terminal = sequence.at(-1);
  const archive = terminal === "archive";
  const policy = terminal === "halt" ? { limits: { maxTotalSteps: 1 }, rigor: { budgetDelta: { lean: 0 } } } : {};
  const p = fixture.makeProject({ id: "2026-01-02-parity", policy });
  if (archive) {
    if (fixture === ten) {
      fs.writeFileSync(path.join(p.changeDir, "change.md"), `---\nchange_id: ${p.id}\nstatus: planned\ncreated: 2026-01-02\n---\n`);
    }
    gitInit(p);
    commitFiles(p, ["README.md"]);
  }
  const opts = { script: path.join(root, "shared/scripts/route.mjs"), env: gitEnv(p) };
  const snapshots = [];
  function call(...args) {
    const result = run(p, args, opts);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.ok(result.json, result.stdout);
    snapshots.push({ response: result.json, log: readLogEntries(p) });
    return result.json;
  }
  let action = call("init", p.id, "--chain", fixture.id, "--goal", "fix typo", "--rigor", rigor, ...(archive ? ["--archive"] : []));
  for (const instruction of sequence.slice(0, -1)) {
    const [template, outcome] = instruction.split(":");
    const entry = snapshots.at(-1).log.at(-1);
    assert.equal(action.action, "run", action.reason);
    assert.equal(action.step, entry.step);
    assert.equal(entry.template, template, action.reason);
    complete(p, template, outcome);
    action = call("next", p.id);
    const settled = snapshots.at(-1).log.find(e => e.n === entry.n);
    if (outcome === "orchestrator-error") {
      assert.equal(action.n, entry.n);
      assert.equal(action.neutralRetry.count, 1);
    } else {
      assert.equal(settled.ok, outcome !== "failed", JSON.stringify(settled));
      if (outcome && outcome !== "failed") assert.equal(settled.review.verdict, outcome);
    }
  }
  assert.equal(action.action, terminal, action.reason);
  if (terminal === "halt") assert.equal(action.reason, "Step budget 1 spent.");
  if (archive) assert.match(action.commit, /^[a-f0-9]{7}$/);
  const status = call("status", p.id);
  assert.equal(status.rigor, rigor);
  assert.equal(status.policyProblem, undefined);

  return JSON.parse(JSON.stringify(snapshots, function (key, value) {
    if (typeof value === "number" && ["at", "startedAt", "finishedAt"].includes(key)) return "<time>";
    if (key === "mtimes") return Object.fromEntries(Object.entries(value).map(([name, time]) => [name, time > 0 ? "<mtime>" : time]));
    if (archive && key === "commit" && value === action.commit) return "<commit>";
    if (archive && key === "reason" && value === action.reason) return value.replace("committed " + action.commit, "committed <commit>");
    return typeof value === "string" ? value.replaceAll(p.root, "<project>") : value;
  }));
}

const rows = [];
try {
  for (const [fixture, rigor, sequence] of scripts) {
    const [baseline, candidate] = roots.map(root => replay(root, fixture, rigor, sequence));
    assert.deepEqual(candidate, baseline);
    rows.push(`| ${fixture.id} | ${rigor} | ${sequence.join(" → ")} | Match |`);
  }
} finally {
  cleanupAll();
}

console.log(`# Routing parity

Compared the git archive export of \`750e5e5295cc2a291e9995a4e5bfa3eaaa365e81\` with the candidate using Node.js ${process.version}. All eight runs matched. The comparison checks the merged plugin policy and every JSON response and run log after init, each next and status. Steps use simulated results and fresh files. Archive runs stop at the real archive dispatch after the local pre-archive commit. Budget runs use a one-step limit.

| Chain | Rigor | Templates, outcomes and terminal action | Result |
| --- | --- | --- | --- |
${rows.join("\n")}

The only normalized values are scratch project roots, dispatch and completion times, retry and skip times, positive file modification times and the pre-archive commit ID in the archive result and reason. Provenance hashes in metadata are outside the comparison. The prompt references did not require path substitutions. No differences remained.

To repeat, run \`node context/changes/chain-interface/parity.mjs <baseline-export> .\` in the candidate checkout.`);
