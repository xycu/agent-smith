import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  cleanupAll, writeLog, entry, readLogEntries, writeResult, run, writeMetaFile, gitAvailable, gitEnv,
  gitInit, commitFiles,
} from "../../../shared/test/helpers.mjs";
import { makeOpenspecProject, initOpenspec, writeArtifacts, moveToArchive } from "./openspec-helpers.mjs";

after(cleanupAll);

const noGit = !gitAvailable() && "git is not available";
const PASS = "Verdict: PASS\nCritical: 0\nWarnings: 0\n\n## Critical\n\n## Warnings\n";
const FAULT = { status: "orchestrator-error", note: "prompt truncated\nby the harness" };

// ---- OpenSpec chain ---------------------------------------------------------------------------------------------------

test("OpenSpec chain: an os-apply rerun keeps the prompt, the tier and the pre-fault ticks", () => {
  const project = makeOpenspecProject({ proposal: true, specs: 1, tasks: { done: 0, open: 2 } });
  const first = initOpenspec(project, "Add a thing");
  assert.equal(first.status, 0, first.stdout);
  assert.equal(first.json.step, "os-apply");
  // The lost run ticked a row before the fault was declared.
  writeArtifacts(project, { tasks: { done: 1, open: 1 } });
  writeResult(project, FAULT);
  const res = run(project, ["next", project.id, "--chain", "openspec"]);
  assert.equal(res.json.action, "run", res.stdout);
  for (const key of ["n", "step", "agent", "model", "effort", "reason", "prompt", "resultFile"]) {
    assert.deepEqual(res.json[key], first.json[key], key);
  }
  assert.deepEqual(res.json.neutralRetry, { count: 1, cap: 2 });
  assert.doesNotMatch(res.json.reason, /failed attempt/);
  const [e] = readLogEntries(project);
  assert.equal(e.before.ticks, 0);
  assert.doesNotMatch(e.tierWhy, /\+1 for 1 failed attempt\(s\)/);
  // The real result verifies on the ticks the lost run and the rerun made together.
  writeArtifacts(project, { tasks: { done: 2, open: 0 } });
  writeResult(project, { status: "done", note: "applied" });
  const verify = run(project, ["next", project.id, "--chain", "openspec"]);
  assert.equal(verify.json.step, "os-verify", verify.stdout);
  const log = readLogEntries(project);
  assert.equal(log[0].ok, true);
  assert.equal(log[0].neutralRetries.length, 1);
  assert.equal(Object.hasOwn(log[0], "pendingPrompt"), false);
  const st = run(project, ["status", project.id, "--chain", "openspec"]);
  assert.equal(st.json.steps[0].neutralRetries, 1);
});

test("OpenSpec chain: an archived-run report keeps the Neutral reruns section", { skip: noGit }, () => {
  const project = makeOpenspecProject({ proposal: true, specs: 1, tasks: { done: 2, open: 0 }, verify: PASS });
  writeLog(project, [
    entry(1, "os-apply", { template: "os-apply", neutralRetries: [{ at: 1, note: "Agent call refused" }] }),
    entry(2, "os-verify", { review: { verdict: "PASS", critical: 0, warnings: 0 } }),
  ]);
  writeMetaFile(project, { id: "demo", goal: "Add a thing", chain: "openspec", archive: true });
  gitInit(project);
  commitFiles(project, ["README.md"]);
  const res = run(project, ["next", project.id], { env: gitEnv(project) });
  assert.equal(res.json.action, "archive", res.stdout);
  const moved = moveToArchive(project);
  const report = fs.readFileSync(path.join(moved, "orchestrate/report.md"), "utf8");
  assert.match(report, /^## Neutral reruns$/m);
  assert.match(report, /^- step 1 os-apply: 1 rerun after an orchestrator fault$/m);
  assert.match(report, /^ {2}- Agent call refused$/m);
  assert.match(report, /^\| 1 \| os-apply \| .* \| ok, 1 neutral rerun \| - \|$/m);
});
