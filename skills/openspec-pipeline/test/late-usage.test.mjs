import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  cleanupAll, commitFiles, gitInit, writeLog, writeMetaFile, readLogEntries, readReportFile, entry,
} from "../../../shared/test/helpers.mjs";
import { makeOpenspecProject, moveToArchive } from "./openspec-helpers.mjs";
import {
  skip, FIG, FLAGS, snapshot, usage, nextIn, subject, showNames, folderStatus, blob,
} from "../../../shared/test/late-usage-cases.mjs";

after(cleanupAll);

// ---- 1.6 OpenSpec chain -----------------------------------------------------------------------

function openspecRun(outcome = null) {
  const project = makeOpenspecProject({ proposal: true, specs: 1, tasks: { done: 1 } });
  writeLog(project, [
    entry(1, "os-propose"),
    entry(2, "os-apply", outcome ? {} : { result: undefined, verified: undefined, ok: undefined, finishedAt: undefined, pendingPrompt: "p" }),
  ]);
  writeMetaFile(project, { id: "demo", goal: "fix typo", chain: "openspec", rigor: { level: "standard" }, ...(outcome ? { outcome } : {}) });
  return project;
}

test("1.6 OpenSpec: attach with --chain openspec and without the flag on a running run", () => {
  for (const extra of [["--chain", "openspec"], []]) {
    const project = openspecRun();
    const res = usage(project, 1, [...FLAGS, ...extra]);
    assert.equal(res.status, 0, res.stdout);
    assert.equal(res.json.step, "os-propose");
    assert.deepEqual(readLogEntries(project)[0].usage, FIG);
    assert.equal(fs.existsSync(path.join(project.agentDir, "report.md")), false);
  }
});

test("1.6 OpenSpec: an ended run gets its report.md rewritten, with and without the flag", () => {
  for (const extra of [["--chain", "openspec"], []]) {
    const project = openspecRun({ action: "done", reason: "verify passed", manualPending: [] });
    const res = usage(project, 2, [...FLAGS, ...extra]);
    assert.equal(res.status, 0, res.stdout);
    assert.equal(res.json.report, "openspec/changes/demo/agent-smith/report.md");
    assert.match(readReportFile(project), /\| 2 \| os-apply \| .* \| 1200 \|/);
  }
});

test("1.6 OpenSpec: a moved change halts as archived and writes nothing; a missing folder is refused", () => {
  const project = openspecRun({ action: "done", reason: "ok", manualPending: [] });
  const target = moveToArchive(project);
  const before = snapshot(target);
  for (const extra of [["--chain", "openspec"], []]) {
    const res = usage(project, 2, [...FLAGS, ...extra]);
    assert.equal(res.status, 1, res.stdout);
    assert.equal(res.json.action, "halt");
    assert.match(res.json.reason, /is archived at/);
  }
  assert.deepEqual(snapshot(target), before);

  const none = makeOpenspecProject({ change: false });
  const res = usage(none, 1, [...FLAGS, "--chain", "openspec"]);
  assert.equal(res.status, 1, res.stdout);
  assert.equal(res.json.attached, false);
  assert.match(res.json.reason, /No OpenSpec change folder/);
});

// ---- 2.3 OpenSpec --archive run ---------------------------------------------------------------

test("2.3 OpenSpec --archive: the commit holds only openspec/changes/demo/ and the committed report shows the figure", { skip }, () => {
  const PASS = "Verdict: PASS\nCritical: 0\nWarnings: 0\n\n## Critical\n\n## Warnings\n";
  const project = makeOpenspecProject({ proposal: true, specs: 1, tasks: { done: 2, open: 0 }, verify: PASS });
  writeLog(project, [entry(1, "os-apply", { template: "os-apply" }), entry(2, "os-verify", { review: { verdict: "PASS", critical: 0, warnings: 0 } })]);
  writeMetaFile(project, { id: "demo", goal: "Add a thing", chain: "openspec", archive: true });
  gitInit(project);
  commitFiles(project, ["README.md"]);
  assert.equal(nextIn(project).json.action, "archive");
  const res = usage(project, 2, [...FLAGS, "--chain", "openspec"]);
  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.equal(subject(project), "chore(demo): add late usage figure of step 2");
  const names = showNames(project);
  assert.ok(names.length > 0 && names.every((n) => n.startsWith("openspec/changes/demo/")), names.join(", "));
  assert.equal(folderStatus(project), "");
  assert.match(blob(project, "agent-smith/report.md"), /\| 2 \| os-verify \| .* \| 1200 \|/);
});
