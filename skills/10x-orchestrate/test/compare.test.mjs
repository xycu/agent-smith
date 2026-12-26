// Tests for the baseline arm (baseline-policy.json), the compare policy key and usage intake.
// Black-box through the CLI in scratch projects. Test names start with the plan row number.
import { pluginPolicy } from "../../../shared/scripts/state.mjs";
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  cleanupAll, run, init, next, writeResult, readLogEntries, readMetaFile, gitAvailable, gitEnv, gitInit,
  commitFiles, entry, seedRun, preUpgradeDispatch,
} from "../../../shared/test/helpers.mjs";
import { makeProject, planText, writePlan } from "./fixture.mjs";

after(cleanupAll);

const SKILL_DIR = path.resolve(import.meta.dirname, "..");
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(SKILL_DIR, name), "utf8"));
const BASELINE = readJson("baseline-policy.json");
const DEFAULT = pluginPolicy();

// ---- 1.1 baseline file guard -----------------------------------------------------

test("1.1 baseline file has exactly ladder, rigor and score, all sonnet/high, standard rigor, no plan-review skip, no scorer", () => {
  assert.deepEqual(Object.keys(BASELINE).sort(), ["ladder", "rigor", "score"]);
  assert.deepEqual(BASELINE.score, { minRigor: null });
  for (const tier of BASELINE.ladder) assert.deepEqual(tier, { model: "sonnet", effort: "high" });
  const highestMax = Math.max(...Object.values(DEFAULT.steps).map((s) => s.maxTier));
  assert.ok(BASELINE.ladder.length >= highestMax + 1, "ladder covers every step maxTier");
  assert.ok(BASELINE.ladder.length >= DEFAULT.ladder.length, "ladder is as long as the default ladder");
  assert.deepEqual(Object.keys(BASELINE.rigor).sort(), ["fromGoal", "skipPlanReviewAt"]);
  assert.deepEqual(BASELINE.rigor.fromGoal, { short: "standard", plain: "standard", hard: "standard" });
  assert.deepEqual(BASELINE.rigor.skipPlanReviewAt, []);
});

// ---- 1.2 the file pins the first step, the default policy does not ----------------

function firstStep(goal, policy) {
  const project = makeProject({ policy });
  const res = init(project, goal);
  assert.equal(res.status, 0, res.stderr);
  return { res: res.json, rigor: readMetaFile(project).rigor.level };
}

test("1.2 baseline file starts a hard-keyword goal and a short goal at sonnet/high and standard", () => {
  const hardDefault = firstStep("refactor the auth module", null);
  assert.equal(hardDefault.res.step, "plan");
  assert.equal(hardDefault.res.model, "opus");
  assert.equal(hardDefault.res.effort, "high");
  const hardBase = firstStep("refactor the auth module", BASELINE);
  assert.equal(hardBase.res.step, "plan");
  assert.equal(hardBase.res.model, "sonnet");
  assert.equal(hardBase.res.effort, "high");
  assert.equal(hardBase.rigor, "standard");

  const shortDefault = firstStep("fix typo", null);
  assert.equal(shortDefault.res.model, "sonnet");
  assert.equal(shortDefault.res.effort, "medium");
  assert.equal(shortDefault.rigor, "lean");
  const shortBase = firstStep("fix typo", BASELINE);
  assert.equal(shortBase.res.model, "sonnet");
  assert.equal(shortBase.res.effort, "high");
  assert.equal(shortBase.rigor, "standard");
});

// ---- 1.3 plan review is skipped by default and not under the baseline file -------

const noGit = !gitAvailable() && "git is not installed";

function gitProject(policy) {
  const project = makeProject({ policy });
  gitInit(project);
  for (let i = 1; i <= 10; i++) commitFiles(project, [`s${i}.js`], { message: `c${i}` });
  return project;
}

const withGit = (project, args) => run(project, args, { env: gitEnv(project) });

// Plan step done: plan.md written after the step started, result "done".
function finishPlan(project, text) {
  writePlan(project, text);
  const later = new Date(Date.now() + 5000);
  fs.utimesSync(project.planFile, later, later);
  writeResult(project, { status: "done", note: "planned" });
}

function afterPlan(policy) {
  const project = gitProject(policy);
  const first = withGit(project, ["init", project.id, "--goal", "fix typo"]);
  assert.equal(first.json.step, "plan");
  finishPlan(project, planText({ files: ["**File**: `x.js`"] }));
  const second = withGit(project, ["next", project.id]);
  return { project, second };
}

test("1.3 plan review is skipped under the default policy and runs at sonnet/high under the baseline file", { skip: noGit }, () => {
  const control = afterPlan(null);
  assert.equal(control.second.json.step, "implement");
  const skips = readLogEntries(control.project).filter((e) => e.skipped);
  assert.equal(skips.length, 1);
  assert.equal(skips[0].step, "plan-review");

  const baseline = afterPlan(BASELINE);
  assert.equal(baseline.second.json.step, "plan-review");
  assert.equal(baseline.second.json.model, "sonnet");
  assert.equal(baseline.second.json.effort, "high");
  assert.equal(readLogEntries(baseline.project).filter((e) => e.skipped).length, 0);
});

test("2.11 a log written by the real router under the baseline file is read with the written total", () => {
  const baseline = makeProject({ policy: BASELINE });
  assert.equal(init(baseline, "fix typo").status, 0);
  writePlan(baseline, planText());
  const later = new Date(Date.now() + 5000);
  fs.utimesSync(baseline.planFile, later, later);
  preUpgradeDispatch(baseline);
  writeResult(baseline, { status: "done", note: "planned", usage: { totalTokens: 1234, toolUses: 2, durationMs: 50 } });
  assert.equal(next(baseline).status, 0);
  const routed = makeProject();
  seedRun(routed, [entry(1, "plan", { usage: { totalTokens: 600, toolUses: 2, durationMs: 100 } })], {
    goal: "fix typo", baseSha: "a".repeat(40), rigor: { level: "standard" }, outcome: { action: "done" },
  });
  const res = run(routed, ["compare", "demo", "--baseline", baseline.root]);
  assert.equal(res.status, 0, res.stderr);
  assert.ok(res.json.baseline.steps >= 1);
  assert.equal(res.json.baseline.tokens.total, 1234);
  assert.equal(res.json.pinned, true);
  assert.equal(res.json.verdict, "not comparable");
  assert.ok(res.json.reasons.includes("outcome-not-done:baseline"));
});

// ---- llm-complexity-scorer, Phase 4: baseline arm and the scorer A/B -------------------

const PLAIN = "Add a retry counter to the status output so the report shows how often each step ran again";

// The override file written as the user copies it: the raw file, not through writeOverride.
// Run isolation is turned off on top of it, so the scratch project needs no linked worktree.
function copiedOverride(text) {
  const project = makeProject();
  const value = { ...JSON.parse(text), isolation: { require: false }, claudeCapture: { require: false } };
  fs.writeFileSync(path.join(project.root, "context/foundation/orchestrate-policy.json"), JSON.stringify(value));
  return project;
}

test("4.2 a baseline-policy run at standard starts with plan, the shipped default with score", () => {
  const baseline = copiedOverride(fs.readFileSync(path.join(SKILL_DIR, "baseline-policy.json"), "utf8"));
  const res = init(baseline, PLAIN, ["--rigor", "standard"]);
  assert.equal(res.status, 0, res.stdout);
  assert.equal(res.json.step, "plan");
  assert.equal(res.json.model, "sonnet");
  assert.equal(res.json.effort, "high");
  assert.equal(readMetaFile(baseline).rigor.level, "standard");
  assert.ok(readLogEntries(baseline).every((e) => e.step !== "score"), "no score entry, run or skip");

  const shipped = copiedOverride("{}");
  const control = init(shipped, PLAIN, ["--rigor", "standard"]);
  assert.equal(control.json.step, "score");
});
