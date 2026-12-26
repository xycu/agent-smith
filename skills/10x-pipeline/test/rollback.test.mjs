// Failed-step rollback (worktree-step-commits, Phase 4): a failed step of an isolated run is snapshotted under
// refs/orchestrate/<id>/<run token>/failed-<n> and the worktree is reset to its startSha before the next step is decided; a halt
// in the same call undoes the reset. Real linked worktrees in scratch repositories, hermetic git.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { cleanupAll, chainRepo, gitAvailable, gitEnv, writeResult, writeLog, readLogEntries, entry } from "../../../shared/test/helpers.mjs";
import * as fixture from "./fixture.mjs";

after(cleanupAll);
const { freshPlan: writePlan, freshReview: writeReview, planText } = fixture;
const { repo, worktree, initIn, nextIn, head, freshRun, gw } = chainRepo(fixture);
const skip = !gitAvailable() && "git is not available";
// The side ref of step n: refs/orchestrate/<id>/<run token>/failed-<n>, the token being the first 12 hex characters
// of meta.startCommit, or of the first logged startSha when init staged nothing.
const runToken = (project) => {
  const meta = JSON.parse(fs.readFileSync(path.join(project.agentDir, "meta.json"), "utf8"));
  const sha = typeof meta.startCommit === "string" ? meta.startCommit : readLogEntries(project).find((e) => e.startSha)?.startSha;
  return String(sha).slice(0, 12);
};
const REF = (project, n) => `refs/orchestrate/demo/${runToken(project)}/failed-${n}`;

const refExists = (wt, ref) => spawnSync("git", ["-C", wt.top, "rev-parse", "-q", "--verify", ref], { env: gitEnv(wt) }).status === 0;
const showFile = (wt, rev, rel) => gw(wt, ["show", `${rev}:${rel}`]);
const at = (file) => fs.statSync(file).mtimeMs;
const near = (a, b) => Math.abs(a - b) < 2;
const touch = (file, ms) => fs.utimesSync(file, ms / 1000, ms / 1000);
const CHANGE = "context/changes/demo";
const PLAN_REVIEW = (wt) => path.join(wt.changeDir, "reviews/plan-review.md");

// Plan ok, plan review ok: the run waits for the result of its first implement step.
function toImplement(wt, plan) {
  writePlan(wt, plan);
  writeResult(wt, { status: "done", note: "planned" });
  const review = nextIn(wt);
  assert.equal(review.json.step, "plan-review", review.stdout);
  writeReview(wt, "plan-review", { verdict: "SOUND" });
  writeResult(wt, { status: "done", note: "reviewed" });
  const impl = nextIn(wt);
  assert.equal(impl.json.step, "implement", impl.stdout);
  return impl;
}

test("failed replan halt restores partial edits and a committed repair survives later rollback", { skip }, () => {
  const { wt } = freshRun(["--rigor", "standard"]);
  const plan = planText({ phases: 1, rowsPerPhase: 2, done: 1 });
  toImplement(wt, plan);
  for (const step of ["implement", "plan"]) {
    writeResult(wt, { status: "failed", note: "implementation blocked" });
    const routed = nextIn(wt);
    assert.equal(routed.json.step, step, routed.stdout);
  }
  const pending = readLogEntries(wt).at(-1);
  assert.equal(pending.template, "plan-replan");
  const partial = `${plan}\nPartial edits from the failed re-plan.\n`;
  writePlan(wt, partial);
  writeResult(wt, { status: "failed", note: "could not correct plan" });
  const halted = nextIn(wt);
  assert.equal(halted.json.action, "halt", halted.stdout);
  assert.match(halted.json.reason, /Commit the repair before resuming/);
  assert.equal(fs.readFileSync(wt.planFile, "utf8"), partial);
  assert.equal(head(wt), pending.startSha);
  const failure = readLogEntries(wt).at(-1);
  assert.equal(failure.ok, false);
  assert.equal(failure.kept, REF(wt, pending.n));
  assert.match(nextIn(wt).json.reason, /content is unchanged/);

  const repair = `${plan}\nOwner repaired the plan.\n`;
  writePlan(wt, repair);
  gw(wt, ["add", `${CHANGE}/plan.md`]);
  gw(wt, ["commit", "-q", "-m", "fix(demo): repair the plan"]);
  const repaired = head(wt);
  assert.equal(initIn(wt).json.step, "implement");
  const attempt = readLogEntries(wt).at(-1);
  assert.equal(attempt.startSha, repaired);
  writePlan(wt, `${repair}\nUnfinished implementation edits.\n`);
  writeResult(wt, { status: "failed", note: "implementation needs a retry" });
  assert.equal(nextIn(wt).json.step, "implement");
  const log = readLogEntries(wt);
  assert.deepEqual(log.find((e) => e.n === pending.n), failure);
  assert.equal(log.find((e) => e.n === attempt.n).rolledBack, REF(wt, attempt.n));
  assert.equal(head(wt), repaired);
  assert.equal(fs.readFileSync(wt.planFile, "utf8"), repair);
});

test("4.1 a failed implement that ticked every row is followed by implement, from the restored plan", { skip }, () => {
  const { wt } = freshRun();
  toImplement(wt, planText({ phases: 2 }));
  const start = readLogEntries(wt)[2].startSha;
  assert.equal(start, head(wt));
  writePlan(wt, planText({ phases: 2, done: 2 }));
  writeResult(wt, { status: "failed", note: "tests red" });
  const res = nextIn(wt);
  assert.equal(res.json.action, "run", res.stdout);
  assert.equal(res.json.step, "implement");
  const entries = readLogEntries(wt);
  assert.equal(entries[2].rolledBack, REF(wt, 3));
  assert.equal(entries[3].step, "implement");
  assert.equal(entries[3].before.autoDone, 0);
  assert.equal(head(wt), start);
});

test("4.1 a run that starts with a reviewed plan: a rolled-back implement keeps the review fresh", { skip }, () => {
  const main = repo();
  const wt = worktree(main);
  writePlan(wt, planText({ phases: 1 }));
  writeReview(wt, "plan-review", { verdict: "SOUND" });
  touch(wt.planFile, Date.parse("2026-01-01T10:00:00Z"));
  touch(PLAN_REVIEW(wt), Date.parse("2026-01-01T11:00:00Z"));
  const first = initIn(wt);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.equal(first.json.step, "implement");
  writePlan(wt, planText({ phases: 1, done: 1 }));
  writeResult(wt, { status: "failed", note: "red" });
  const res = nextIn(wt);
  assert.equal(res.json.step, "implement", res.stdout);
  assert.ok(near(at(wt.planFile), Date.parse("2026-01-01T10:00:00Z")));
});

test("4.1 a run that starts with a stale review: a rolled-back plan review that rewrote it runs again", { skip }, () => {
  const main = repo();
  const wt = worktree(main);
  writePlan(wt, planText({ phases: 1 }));
  writeReview(wt, "plan-review", { verdict: "SOUND" });
  touch(PLAN_REVIEW(wt), Date.parse("2026-01-01T10:00:00Z"));
  touch(wt.planFile, Date.parse("2026-01-01T11:00:00Z"));
  const first = initIn(wt);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.equal(first.json.step, "plan-review");
  writeReview(wt, "plan-review", { verdict: "REVISE" });
  writeResult(wt, { status: "failed", note: "review cut short" });
  const res = nextIn(wt);
  assert.equal(res.json.step, "plan-review", res.stdout);
  assert.ok(near(at(PLAN_REVIEW(wt)), Date.parse("2026-01-01T10:00:00Z")));
  assert.match(fs.readFileSync(PLAN_REVIEW(wt), "utf8"), /SOUND/);
});

test("4.1 a failed tdd entry with uncommitted rows is not reset; implement-retry sees its ticks", { skip }, () => {
  const { wt } = freshRun();
  const start = head(wt);
  writePlan(wt, planText({ phases: 1, done: 1 }));
  writeReview(wt, "plan-review", { verdict: "SOUND" });
  fs.writeFileSync(path.join(wt.top, "code.js"), "export const x = 1;\n");
  writeLog(wt, [
    entry(1, "plan", { startSha: start, commit: null }),
    entry(2, "plan-review", { startSha: start, commit: null }),
    entry(3, "implement", {
      template: "implement-tdd", startSha: start, executor: "tdd", phase: 1, lastPhase: 1,
      before: { autoDone: 0, head: start, done: [] }, ok: false, verified: false, uncommitted: ["1.1"],
    }),
  ]);
  const res = nextIn(wt);
  assert.equal(res.json.action, "run", res.stdout);
  assert.equal(res.json.step, "implement");
  assert.match(res.json.reason, /ticked without a code commit \(1\.1\)/);
  assert.equal(readLogEntries(wt)[3].template, "implement-retry");
  assert.equal(Object.hasOwn(readLogEntries(wt)[2], "rolledBack"), false);
  assert.equal(refExists(wt, REF(wt, 3)), false);
  assert.ok(fs.existsSync(path.join(wt.top, "code.js")));
  assert.match(fs.readFileSync(wt.planFile, "utf8"), /- \[x\] 1\.1/);
});

test("4.1 a second implement failure followed by plan-replan is reset", { skip }, () => {
  const { wt } = freshRun(["--rigor", "standard"]);
  toImplement(wt, planText({ phases: 1 }));
  fs.writeFileSync(path.join(wt.top, "one.js"), "1\n");
  writeResult(wt, { status: "failed", note: "first" });
  assert.equal(nextIn(wt).json.step, "implement");
  const start = head(wt);
  fs.writeFileSync(path.join(wt.top, "two.js"), "2\n");
  writeResult(wt, { status: "failed", note: "second" });
  const res = nextIn(wt);
  assert.equal(res.json.action, "run", res.stdout);
  assert.equal(readLogEntries(wt)[4].template, "plan-replan");
  assert.equal(readLogEntries(wt)[3].rolledBack, REF(wt, 4));
  assert.equal(head(wt), start);
  assert.equal(fs.existsSync(path.join(wt.top, "two.js")), false);
  assert.equal(showFile(wt, REF(wt, 4), "two.js"), "2");
});
