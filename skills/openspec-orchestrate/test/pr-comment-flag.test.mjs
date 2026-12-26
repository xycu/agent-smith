import test, { after } from "node:test";
import assert from "node:assert/strict";
import {
  cleanupAll, run, readMetaFile, writeMetaFile, writeLog, entry, gitInit, commitFiles, gitAvailable, gitEnv,
} from "../../../shared/test/helpers.mjs";
import { makeOpenspecProject, initOpenspec } from "./openspec-helpers.mjs";

after(cleanupAll);

const noGit = !gitAvailable();

// A finished OpenSpec run, as finishedRun of openspec-archive.test.mjs builds it.
function finishedOpenspec({ archive = true, prComment = true } = {}) {
  const project = makeOpenspecProject({
    proposal: true, specs: 1, tasks: { done: 2, open: 0 }, verify: "Verdict: PASS\nCritical: 0\nWarnings: 0\n\n## Critical\n\n## Warnings\n",
  });
  writeLog(project, [entry(1, "os-apply", { template: "os-apply" }), entry(2, "os-verify", { review: { verdict: "PASS", critical: 0, warnings: 0 } })]);
  writeMetaFile(project, {
    id: "demo", goal: "Add a thing", chain: "openspec", ...(archive ? { archive: true } : {}), ...(prComment ? { prComment: true } : {}),
  });
  gitInit(project);
  commitFiles(project, ["README.md"]);
  return project;
}

test("--chain openspec stores, keeps and clears prComment the same way", () => {
  const project = makeOpenspecProject({ proposal: true });
  assert.notEqual(initOpenspec(project, "Add a thing", ["--pr-comment"]).json.action, "halt");
  assert.equal(readMetaFile(project).prComment, true);
  initOpenspec(project, "Add a thing");
  assert.equal(readMetaFile(project).prComment, true);
  assert.equal(run(project, ["status", project.id, "--chain", "openspec"]).json.prComment, true);
  initOpenspec(project, "Add a thing", ["--pr-comment", "false"]);
  assert.equal(readMetaFile(project).prComment, false);
});

test("OpenSpec done and archive action carry prComment: true", { skip: noGit }, () => {
  const done = run(finishedOpenspec({ archive: false }), ["next", "demo", "--chain", "openspec"]);
  assert.equal(done.json.action, "done", done.stdout);
  assert.equal(done.json.prComment, true);
  const project = finishedOpenspec();
  const arch = run(project, ["next", "demo", "--chain", "openspec"], { env: gitEnv(project) });
  assert.equal(arch.json.action, "archive", arch.stdout);
  assert.equal(arch.json.prComment, true);
  assert.deepEqual(arch.json.summary, { reason: "OpenSpec verify PASS", manualPending: [], steps: 2 });
});
