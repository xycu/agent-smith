import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { run, writeLog, writeMetaFile, entry, gitInit, commitFiles } from "./helpers.mjs";
import { PRESET, codexFixture, runnerLeftovers } from "./codex-helpers.mjs";
import { chainFixture } from "./chains.mjs";

export const modelLadder = model => PRESET.ladder.map(rung => ({ ...rung, model }));

export function assertNativeSuspension(w, reason) {
  const leftovers = runnerLeftovers(w);
  assert.equal(leftovers.length, 1, "only native ownership remains");
  const lock = path.join(w.tmp, leftovers[0]);
  assert.match(lock, /\.lock$/);
  assert.ok(reason.startsWith(`Execution suspended: native ownership unresolved (lock file ${lock}, thread root-fixture).`), reason);
  assert.ok(reason.length <= 2048);
  assert.match(reason, /Keep the enabling revision and TMPDIR/);
  assert.match(reason, /Await an active runner through its existing handle/);
  assert.match(reason, /authorized owner must inspect the recorded thread and its descendants, prove settlement and arrange router-owned recovery before mutation, relaunch or publication/);
  assert.match(reason, /Automatic recovery for a retained native lock is unavailable/);
  return lock;
}

export const reply = 'RESULT: {"status":"done"}';
export const failedRoot = { status: "failed", startedAt: 10, completedAt: 20 };
export const failedTurn = { fileReply: "", events: [{ type: "turn.failed" }], turns: { "root-fixture": { data: [failedRoot] } } };

export function archiveFixture(chain) {
  const w = codexFixture(chain, chain === "openspec" ? { id: chainFixture("openspec").DATED_CHANGE } : {});
  const p = w.project;
  if (chain === "10x") {
    chainFixture("10x").freshPlan(p, chainFixture("10x").planText({ done: 1 }));
    fs.writeFileSync(path.join(p.changeDir, "change.md"), "---\nchange_id: demo\nstatus: impl_reviewed\ncreated: 2026-01-01\n---\n");
    chainFixture("10x").freshReview(p, "plan-review", { verdict: "SOUND" });
    chainFixture("10x").freshReview(p, "impl-review", { verdict: "APPROVED" });
  } else {
    chainFixture("openspec").writeArtifacts(p, { proposal: true, design: true, specs: 1, tasks: { done: 1 }, verify: "Verdict: PASS\nCritical: 0\nWarnings: 0\n\n## Critical\n\n## Warnings\n" });
  }
  writeLog(p, [entry(1, chain === "10x" ? "implement" : "os-apply", { provider: "openai", profile: null }),
    entry(2, chain === "10x" ? "impl-review" : "os-verify", { provider: "openai", profile: null })]);
  writeMetaFile(p, { id: p.id, host: "codex", goal: "fixture", archive: true, ...(chain === "openspec" ? { chain } : {}) });
  gitInit(p);
  commitFiles(p, ["README.md"]);
  const archive = run(p, ["next", p.id, "--chain", chain], { env: w.env });
  assert.equal(archive.json.action, "archive", archive.stdout);
  w.action = archive.json;
  return w;
}

export { PRESET };
