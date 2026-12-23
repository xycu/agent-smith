// A router error after attachResult must not lose the step result: run.jsonl holds it before last-result.json goes.
import { loadChains } from "../../../shared/scripts/chains.mjs";
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  cleanupAll, run, git, gitEnv, gitInit, init, next, writeResult, writeOverride, readLogEntries, entry,
  skipEntry, preUpgradeDispatch,
} from "../../../shared/test/helpers.mjs";
import { attachResult } from "../../../shared/scripts/flow.mjs";
import { claudeAttemptInput } from "../../../shared/scripts/state.mjs";
import { boundClaudeFixture, collectInput, prependQueuedCommands } from "../../../shared/test/claude-helpers.mjs";
import { makeProject, planText, freshPlan as writePlan } from "./fixture.mjs";
import {
  GOAL, skip, resultPath, executedEntries, projectFor, start, output, nextIn, forged, nativeDispatch,
} from "../../../shared/test/result-persist-cases.mjs";

await loadChains();

after(cleanupAll);
const BROKEN = { rigor: { levels: null } };

test("a router error after the result is read keeps the result in run.jsonl, and the next call routes on", () => {
  const project = makeProject();
  assert.equal(init(project, GOAL).status, 0);
  writePlan(project, planText({ phases: 1, rowsPerPhase: 1 }));
  preUpgradeDispatch(project);
  writeResult(project, { status: "done", note: "wrote plan", usage: { totalTokens: 1234 } });
  writeOverride(project, BROKEN);

  const broken = next(project);
  assert.notEqual(broken.status, 0);
  assert.match(broken.stdout, /Router error/);
  assert.equal(fs.existsSync(path.join(project.agentDir, "last-result.json")), false);
  const [first] = readLogEntries(project);
  assert.equal(first.result.status, "done");
  assert.equal(first.usage.totalTokens, 1234);
  assert.equal(first.ok, true);

  writeOverride(project, {});
  const again = next(project);
  assert.equal(again.status, 0, again.stdout);
  assert.equal(again.json.action, "run");
  assert.doesNotMatch(again.stdout, /has no result/);
  const entries = readLogEntries(project);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries[0].result, first.result);
  assert.equal(entries[1].result, undefined);
});

test("the same in an isolated run with a failed advisory score entry", { skip }, () => {
  const main = makeProject({ policy: { isolation: { require: true }, score: { minRigor: "standard" } } });
  gitInit(main);
  git(main, ["add", "-A"]);
  git(main, ["commit", "-q", "-m", "chore: project"]);
  const top = path.join(main.base, ".claude/worktrees", `agent-smith-${main.id}`);
  git(main, ["worktree", "add", "-q", "-b", `agent-smith/${main.id}`, top]);
  const changeDir = path.join(top, "context/changes", main.id);
  const wt = {
    id: main.id, base: main.base, top, root: top, changeDir,
    agentDir: path.join(changeDir, "agent-smith"), planFile: path.join(changeDir, "plan.md"),
  };
  const env = gitEnv(wt);
  const nextIn = () => run(wt, ["next", wt.id], { env });
  const policy = { isolation: { require: true }, score: { minRigor: "standard" } };

  const started = run(wt, ["init", wt.id, "--goal", GOAL, "--rigor", "standard"], { env });
  assert.equal(started.status, 0, started.stdout + started.stderr);
  assert.equal(readLogEntries(wt)[0].step, "score");
  preUpgradeDispatch(wt);
  writeResult(wt, { status: "done", note: "scored", usage: { totalTokens: 55 } });
  writeOverride(wt, { ...policy, ...BROKEN });

  const broken = nextIn();
  assert.notEqual(broken.status, 0);
  assert.match(broken.stdout, /Router error/);
  assert.equal(fs.existsSync(path.join(wt.agentDir, "last-result.json")), false);
  const [first] = readLogEntries(wt);
  assert.equal(first.result.status, "done");
  assert.equal(first.usage.totalTokens, 55);
  assert.equal(first.ok, false);
  const tracked = git(wt, ["-C", top, "ls-files"]);
  assert.doesNotMatch(tracked, /last-result\.json/);

  writeOverride(wt, policy);
  const again = nextIn();
  assert.equal(again.status, 0, again.stdout);
  assert.doesNotMatch(again.stdout, /has no result/);
  assert.equal(again.json.action, "run");
  assert.deepEqual(readLogEntries(wt)[0].result, first.result);
});

test("result owner boundaries ignore skip rows and preserve unowned and pending input", () => {
  const p = makeProject();
  const paths = { result: resultPath(p), log: path.join(p.agentDir, "run.jsonl") };
  writeResult(p, { status: "done", note: "untouched" });
  const bytes = fs.readFileSync(paths.result);
  for (const log of [[], [skipEntry("score", 0)]]) {
    attachResult(paths, log, {});
    assert.deepEqual(fs.readFileSync(paths.result), bytes);
  }
  const completed = entry(1, "plan");
  const log = [completed, skipEntry("research", 1)];
  attachResult(paths, log, {});
  assert.equal(fs.existsSync(paths.result), false);
  attachResult(paths, log, {});
  assert.deepEqual(log[0], entry(1, "plan"));
  const pending = entry(2, "fix", { result: undefined });
  writeResult(p, { status: "done", note: "pending owner" });
  attachResult({ ...paths, plan: path.join(p.changeDir, "plan.md") }, [completed, pending], {});
  assert.equal(pending.result.note, "pending owner");
  assert.deepEqual(completed, entry(1, "plan"));
});

test("native intake and standalone accounting agree for a background step with queued ancestors", () => {
  const { project, env, capture, row } = nativeDispatch("10x");
  const agentId = "step-agent";
  capture.main[1].toolUseResult = { status: "async_launched", isAsync: true, agentId };
  capture.main[1].timestamp = capture.ts(1);
  prependQueuedCommands(capture.records.get(agentId), 6, capture.ts(-1));
  capture.write();

  writeResult(project, { status: "done", note: "settled" });
  const observed = ["--agent-id", agentId];
  const intake = run(project, ["next", project.id, ...observed], { env });
  assert.equal(intake.status, 0, intake.stdout + intake.stderr);
  const accepted = executedEntries(project)[0];
  assert.equal(accepted.ok, true);
  assert.equal(accepted.usageEvidence.status, "transcript");
  assert.equal(accepted.usage.totalTokens, 151);
  assert.equal(accepted.usageEvidence.requestCount, 4);
  assert.equal(accepted.usageEvidence.sessionCount, 2);

  const descriptor = claudeAttemptInput(row.claudeCaptureMode, capture.descriptor.router, row.pendingCapture, row.startedAt);
  const measured = collectInput(project, descriptor, env, observed);
  assert.deepEqual(measured.usage, accepted.usage);
  assert.deepEqual(measured.usageEvidence, accepted.usageEvidence);
});

for (const [name, flags, reason] of [
  ["missing ID", [], "missing-identity"],
  ["bare ID", ["--agent-id"], "missing-identity"],
  ["path-like ID", ["--agent-id=../step-agent"], "missing-identity"],
  ["child ID", ["--agent-id=leaf-agent"], "missing-identity"],
  ["other description", ["--agent-id=step-agent"], "missing-identity"],
  ["missing source", ["--agent-id=unrecorded"], "missing-source"],
  ["changed session", ["--agent-id=step-agent"], "missing-identity"],
  ["old launch", ["--agent-id=step-agent"], "missing-identity"],
  ["missing launch", ["--agent-id=step-agent"], "incomplete-capture"],
  ["unfinished root", ["--agent-id=step-agent"], "incomplete-capture"],
  ["conflicting version", ["--agent-id=step-agent"], "version-conflict"],
]) {
  test("native intake keeps the verdict with " + name, () => {
    const { project, env, capture } = nativeDispatch("10x");
    if (name === "changed session") env.CLAUDE_CODE_SESSION_ID = "session-B";
    if (name === "other description") capture.metadata.get("step-agent").description += " elsewhere";
    if (name === "unfinished root") {
      capture.metadata.get("step-agent").finished = false;
      Object.assign(capture.main[1].toolUseResult, { totalToolUseCount: 0, totalDurationMs: 5 });
    }
    if (name === "conflicting version") capture.records.get("leaf-agent")[0].version = "2.1.312";
    if (name === "missing launch") capture.main.shift();
    capture.write();
    if (name === "old launch") {
      writeResult(project, { status: "orchestrator-error", note: "retry after settlement" });
      assert.equal(run(project, ["next", project.id], { env }).json.neutralRetry.count, 1);
    }
    writeResult(project, forged);
    const result = run(project, ["next", project.id, ...flags], { env });
    assert.equal(result.status, 0, result.stdout);
    const row = executedEntries(project)[0];
    assert.equal(row.ok, true);
    assert.equal(row.usageEvidence.reason, reason);
    assert.deepEqual(row.result.usageEvidence, row.usageEvidence);
    assert.equal(row.result.agentId, undefined);
    assert.equal(row.result.invocation, undefined);
    assert.equal(row.result.usage?.totalTokens, undefined);
    assert.equal(row.usageEvidence.source, "claude-transcript");
    if (name === "unfinished root") {
      assert.equal(row.usageEvidence.hostVersion, "2.1.311");
      assert.deepEqual(row.usage, { toolUses: 0, durationMs: 5 });
    } else {
      assert.equal(row.usage, undefined);
      assert.equal(row.usageEvidence.hostVersion, "unknown");
    }
    if (name === "unfinished root" || name === "conflicting version") assert.deepEqual(row.usageEvidence.invocation, forged.invocation);
    else assert.equal(row.usageEvidence.invocation, undefined);
  });
}

test("pre-upgrade native intake flags absent evidence and preserves independently observed counters", () => {
  const p = projectFor("10x");
  start(p, "10x");
  preUpgradeDispatch(p);
  output(p, "10x");
  writeResult(p, { status: "done", usage: { durationMs: 0 } });
  const resumed = run(p, ["init", p.id, "--goal", GOAL]);
  assert.equal(resumed.json.n, 2, resumed.stdout);
  const row = executedEntries(p)[0];
  assert.deepEqual(row.usage, { durationMs: 0 });
  assert.equal(row.usageEvidence.reason, "missing-identity");
});

test("telemetry intake needs a unique launch after the saved checkpoint and cross-checks the supplied ID", () => {
  for (const cause of ["competing launch", "wrong ID", "missing checkpoint"]) {
    const p = makeProject({ policy: { claudeCapture: { mode: "telemetry", require: false } } });
    const capture = boundClaudeFixture({ project: p });
    const env = { ...capture.env, AGENT_SMITH_CLAUDE_SESSION: "" };
    start(p, "10x", { env: cause === "missing checkpoint" ? { ...env, AGENT_SMITH_CLAUDE_CAPTURE: "" } : env });
    if (cause === "competing launch") capture.native.push({ ...capture.native[0], tool_use_id: "tool-competing" });
    capture.write();
    output(p, "10x");
    writeResult(p, forged);
    const id = cause === "wrong ID" ? "unrelated" : "step-agent";
    assert.equal(run(p, ["next", p.id, "--agent-id", id], { env }).json.action, "run");
    const row = executedEntries(p)[0];
    assert.equal(row.ok, true);
    assert.equal(row.usage, undefined);
    assert.equal(row.usageEvidence.source, "claude-native");
    assert.equal(row.usageEvidence.invocation, undefined);
    assert.equal(row.usageEvidence.reason, cause === "competing launch" ? "ambiguous-history" : "missing-identity");
  }
});
