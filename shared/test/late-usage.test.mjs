import { loadChains } from "../scripts/chains.mjs";
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  cleanupAll, run, writeResult, seedRun, writeLog, writeMetaFile, readLogEntries, readReportFile, entry,
} from "./helpers.mjs";
import { boundClaudeFixture, collectInput, transcriptEnv, transcriptFixture } from "./claude-helpers.mjs";
import { claudeCaptureCheckpoint, collectClaudeUsage } from "../scripts/claude-usage.mjs";
import { unavailableEvidence } from "../scripts/usage.mjs";
import { chains, chainFixture } from "./chains.mjs";
import { snapshot, usage } from "./late-usage-cases.mjs";

await loadChains();

after(cleanupAll);

// Step 1 done without a figure, step 2 pending. `chain` projects store their chain in meta.json.
function running(over = {}) {
  const project = chainFixture("10x").makeProject(over);
  writeLog(project, [
    entry(1, "plan"),
    entry(2, "plan-review", { result: undefined, verified: undefined, ok: undefined, finishedAt: undefined, pendingPrompt: "the prompt" }),
  ]);
  writeMetaFile(project, { id: "demo", goal: "fix typo", rigor: { level: "standard" } });
  return project;
}

// ---- 1.6 OpenSpec chain -----------------------------------------------------------------------

function openspecRun(outcome = null) {
  const project = chainFixture("openspec").makeProject({ proposal: true, specs: 1, tasks: { done: 1 } });
  writeLog(project, [
    entry(1, "os-propose"),
    entry(2, "os-apply", outcome ? {} : { result: undefined, verified: undefined, ok: undefined, finishedAt: undefined, pendingPrompt: "p" }),
  ]);
  writeMetaFile(project, { id: "demo", goal: "fix typo", chain: "openspec", rigor: { level: "standard" }, ...(outcome ? { outcome } : {}) });
  return project;
}

// Hand-authored invocation evidence, independent of live telemetry availability.
const TREE_EVIDENCE = {
  schemaVersion: 1, status: "verified", scope: "step-tree", source: "codex-rollout", hostVersion: "0.169.0",
  invocation: { host: "codex", rootThreadId: "root", rootTurnId: "turn" },
  sessionCount: 2, requestCount: 4, reconciliation: "response-snapshot",
};
const WAITING_EVIDENCE = {
  schemaVersion: 1, status: "unavailable", scope: "step-tree", source: "codex-rollout", hostVersion: "0.169.0",
  invocation: TREE_EVIDENCE.invocation, reason: "incomplete-capture",
  explanation: "The captured records do not prove complete invocation coverage.",
};

function treeProject(chain) {
  const p = chain === "openspec" ? openspecRun() : running();
  const log = readLogEntries(p);
  log[0].usage = { durationMs: 45, toolUses: 7 };
  log[0].usageEvidence = WAITING_EVIDENCE;
  // Matching descriptions and neutral reruns cannot substitute for the host invocation.
  log[0].neutralRetries = [{ at: 1, note: "repeated description" }];
  writeLog(p, log);
  return p;
}

function treePayload(p, chain, over = {}) {
  const first = readLogEntries(p)[0];
  return { change: p.id, chain, n: 1, step: first.step,
    usage: { totalTokens: 123, durationMs: 45 }, usageEvidence: TREE_EVIDENCE, ...over };
}

function treeFile(p, payload) {
  const file = path.join(p.root, "late-usage.json");
  fs.writeFileSync(file, JSON.stringify(payload));
  return file;
}

for (const { id: chain } of chains) {
  test(`${chain}: a finished transcript rechecks the recorded dispatch and enriches it exactly once`, () => {
    const project = chainFixture(chain).makeProject();
    const env = transcriptEnv(project);
    const first = run(project, ["init", project.id, "--goal", "fix typo", "--chain", chain], { env });
    assert.equal(first.json.action, "run", first.stdout);
    const { step, n } = first.json;
    const capture = transcriptFixture({ project, chain, step, n, startedAt: readLogEntries(project).find(row => row.n === n).startedAt });
    const meta = capture.metadata.get("step-agent");
    meta.finished = false;
    Object.assign(capture.main[1].toolUseResult, { totalToolUseCount: 4, totalDurationMs: 50 });
    capture.write();
    if (chain === "10x") chainFixture("10x").freshPlan(project, chainFixture("10x").planText());
    else chainFixture("openspec").writeArtifacts(project, { proposal: true, specs: 1, tasks: { open: 1 } });
    writeResult(project, { status: "done", note: "finished" });
    const next = run(project, ["next", project.id, "--chain", chain, "--agent-id", "step-agent"], { env });
    assert.equal(next.json.action, "run", next.stdout);
    const statusStep = () => run(project, ["status", project.id, "--chain", chain]).json.steps.find(row => row.n === n);
    const waiting = statusStep();
    assert.equal(waiting.usageEvidence.reason, "incomplete-capture");
    assert.deepEqual(waiting.usage, { toolUses: 4, durationMs: 50 });
    const { collectorInput } = waiting;
    assert.deepEqual(collectorInput, { mode: "transcript", router: { change: project.id, chain, n, step },
      invocation: waiting.usageEvidence.invocation });
    meta.finished = true;
    capture.write();
    const completed = collectInput(project, collectorInput, env);
    assert.equal(completed.usageEvidence.status, "transcript");
    assert.equal(completed.usage.totalTokens, 151);
    const file = treeFile(project, { ...collectorInput.router, usage: { totalTokens: completed.usage.totalTokens },
      usageEvidence: completed.usageEvidence });
    const args = ["--chain", chain, "--usage-file", file];
    assert.equal(usage(project, n, args).json.attached, true);
    assert.equal(statusStep().collectorInput, undefined);
    assert.deepEqual(statusStep().usage, { ...waiting.usage, totalTokens: 151 });
    const bytes = snapshot(project.changeDir);
    assert.equal(usage(project, n, args).json.unchanged, true);
    assert.deepEqual(snapshot(project.changeDir), bytes);
  });

  test(`${chain}: a delayed bound Claude export supplies the recorded step total only once`, () => {
    const project = chain === "openspec" ? openspecRun() : running();
    const log = readLogEntries(project);
    const [first, pending] = log;
    const capture = boundClaudeFixture({ project, chain, n: first.n, step: first.step });
    const checkpoint = claudeCaptureCheckpoint(capture.env);
    const terminal = capture.events.pop();
    capture.write();
    const awaiting = collectClaudeUsage({ ...capture.descriptor, checkpoint }, capture.env);
    assert.equal(awaiting.usageEvidence.reason, "incomplete-capture");
    assert.equal(awaiting.usageEvidence.invocation.sessionId, capture.binding.sessionId);
    assert.equal(awaiting.usage.totalTokens, undefined);
    Object.assign(first, awaiting);
    writeLog(project, log);

    capture.events.push(terminal);
    capture.write();
    const { router } = capture.descriptor;
    const status = run(project, ["status", project.id, "--chain", chain]);
    const { collectorInput } = status.json.steps[0];
    assert.deepEqual(collectorInput, { mode: "telemetry", router, invocation: awaiting.usageEvidence.invocation,
      hostVersion: awaiting.usageEvidence.hostVersion });
    const completed = collectInput(project, collectorInput, capture.env);
    assert.equal(completed.usage.totalTokens, 151);
    assert.equal(completed.usageEvidence.status, "verified");
    const { totalTokens } = completed.usage;
    const file = treeFile(project, { ...router, usage: { totalTokens }, usageEvidence: completed.usageEvidence });
    const args = ["--usage-file", file, "--chain", chain];
    // An exact version match alone cannot qualify a pre-floor telemetry capture.
    const unqualified = { ...completed.usageEvidence, hostVersion: "2.1.310" };
    first.usageEvidence = { ...awaiting.usageEvidence, hostVersion: unqualified.hostVersion };
    writeLog(project, log);
    treeFile(project, { ...router, usage: { totalTokens }, usageEvidence: unqualified });
    const before = snapshot(project.changeDir);
    assert.equal(usage(project, first.n, args).status, 1);
    assert.deepEqual(snapshot(project.changeDir), before);
    first.usageEvidence = awaiting.usageEvidence;
    writeLog(project, log);
    treeFile(project, { ...router, usage: { totalTokens }, usageEvidence: completed.usageEvidence });
    const attached = usage(project, first.n, args);
    assert.equal(attached.status, 0, attached.stdout + attached.stderr);
    assert.equal(attached.json.unchanged, false);
    const [updated, later] = readLogEntries(project);
    assert.deepEqual(updated.usage, { ...awaiting.usage, totalTokens });
    assert.deepEqual(updated.usageEvidence, completed.usageEvidence);
    assert.equal(updated.usageLate, true);
    assert.deepEqual(later, pending);
    const bytes = snapshot(project.changeDir);
    const replay = usage(project, first.n, args);
    assert.equal(replay.json.unchanged, true, replay.stdout);
    assert.deepEqual(snapshot(project.changeDir), bytes);
  });

  test(`${chain}: late transcript totals preserve attribution, counters and identical replay`, () => {
    const p = treeProject(chain);
    const log = readLogEntries(p);
    const capture = transcriptFixture({ project: p, chain, n: 1, step: log[0].step });
    const measure = () => collectClaudeUsage(capture.descriptor, capture.env);
    fs.unlinkSync(path.join(capture.directory, "agent-step-agent.jsonl"));
    const waiting = measure();
    assert.equal(waiting.usageEvidence.reason, "missing-source");
    capture.write();
    const { usage: { totalTokens }, usageEvidence: measured } = measure();
    assert.equal(measured.status, "transcript");
    assert.equal(totalTokens, 151);
    assert.deepEqual(waiting.usageEvidence.invocation, measured.invocation);
    assert.equal(waiting.usageEvidence.hostVersion, measured.hostVersion);
    const attach = (usageEvidence, tokens = totalTokens) => usage(p, 1, ["--usage-file",
      treeFile(p, treePayload(p, chain, { usage: { totalTokens: tokens }, usageEvidence })), "--chain", chain]);

    const returned = capture.main[1].toolUseResult;
    returned.agentId = "contradictory";
    capture.write();
    const noIdentity = measure();
    assert.equal(noIdentity.usageEvidence.invocation, undefined);
    assert.equal(noIdentity.usageEvidence.hostVersion, measured.hostVersion);
    returned.agentId = measured.invocation.agentId;
    fs.writeFileSync(capture.mainFile, "");
    const noVersion = measure();
    assert.deepEqual(noVersion.usageEvidence.invocation, measured.invocation);
    assert.equal(noVersion.usageEvidence.hostVersion, "unknown");
    for (const incomplete of [noIdentity, noVersion]) {
      Object.assign(log[0], incomplete);
      writeLog(p, log);
      const before = snapshot(p.changeDir);
      assert.equal(attach(measured).status, 1);
      assert.deepEqual(snapshot(p.changeDir), before);
    }

    Object.assign(log[0], waiting);
    writeLog(p, log);
    const before = snapshot(p.changeDir);
    for (const over of [{ invocation: { ...measured.invocation, runId: "other" } }, { hostVersion: "2.1.324" },
      { source: "claude-native", status: "verified", reconciliation: "request-records" }]) {
      assert.equal(attach({ ...measured, ...over }).status, 1);
      assert.deepEqual(snapshot(p.changeDir), before);
    }
    const attached = attach(measured);
    assert.equal(attached.status, 0, attached.stdout);
    assert.deepEqual(attached.json.usage, { ...waiting.usage, totalTokens });
    assert.deepEqual(readLogEntries(p).slice(1), log.slice(1));
    assert.deepEqual(attached.json.usageEvidence, measured);
    const after = snapshot(p.changeDir);
    assert.equal(attach(measured).json.unchanged, true);
    assert.equal(attach(measured, 1).status, 1);
    assert.equal(attach({ ...measured, requestCount: 3 }).status, 1);
    assert.deepEqual(snapshot(p.changeDir), after);
  });

  test(`${chain}: structured late tokens fill duration-only usage once for the exact invocation`, () => {
    const p = treeProject(chain);
    const pending = readLogEntries(p)[1];
    const file = treeFile(p, treePayload(p, chain));
    const args = ["--usage-file", file, "--chain", chain];
    const res = usage(p, 1, args);
    assert.equal(res.status, 0, res.stdout);
    assert.equal(res.json.unchanged, false);
    const [first, later] = readLogEntries(p);
    assert.deepEqual(first.usage, { durationMs: 45, toolUses: 7, totalTokens: 123 });
    assert.deepEqual(first.usageEvidence, TREE_EVIDENCE);
    assert.deepEqual(later, pending);
    const bytes = snapshot(p.changeDir);
    const replay = usage(p, 1, args);
    assert.equal(replay.json.unchanged, true, replay.stdout);
    assert.deepEqual(snapshot(p.changeDir), bytes);
  });

  test(`${chain}: late verification removes the usage limitation from an ended run's report`, () => {
    const project = chainFixture(chain).makeProject();
    const step = chainFixture(chain).firstStep;
    seedRun(project, [entry(1, step, { provider: "openai", usage: { durationMs: 45 },
      usageEvidence: unavailableEvidence("missing-source", TREE_EVIDENCE) })],
    { chain, host: "codex", providerMode: "codex", outcome: { action: "done" } });
    const status = run(project, ["status", project.id, "--report", "--chain", chain]);
    assert.equal(status.status, 0, status.stdout + status.stderr);
    assert.match(readReportFile(project), /^Token capture limitations: Codex usage source unavailable \(1 step\)$/m);
    assert.match(readReportFile(project), /Tokens: - \(figures for 0 of 1 steps\)/);

    const file = treeFile(project, treePayload(project, chain));
    const result = usage(project, 1, ["--usage-file", file, "--chain", chain]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(result.json.report, status.json.report);
    const refreshed = readReportFile(project);
    assert.doesNotMatch(refreshed, /^Token capture limitations:/m);
    assert.match(refreshed, /Tokens: 123 \(figures for 1 of 1 steps\)/);
    assert.match(refreshed, /Verified observed host usage: 1 · Unavailable: 0/);
  });

  test(`${chain}: structured late refusals preserve every run file and legacy flags cannot bypass evidence`, () => {
    const p = treeProject(chain);
    const payload = treePayload(p, chain);
    const before = snapshot(p.changeDir);
    for (const over of [
      { change: "another" }, { chain: chain === "10x" ? "openspec" : "10x" },
      { n: 2 }, { step: "same description" },
      { usageEvidence: { ...TREE_EVIDENCE, invocation: { ...TREE_EVIDENCE.invocation, rootTurnId: "other-turn" } } },
      { usageEvidence: { ...TREE_EVIDENCE, schemaVersion: 2 } },
      { usageEvidence: { ...TREE_EVIDENCE, hostVersion: "0.170.0" } },
      { usageEvidence: { ...TREE_EVIDENCE, source: "unknown" } },
      { usageEvidence: WAITING_EVIDENCE },
      { usageEvidence: { ...TREE_EVIDENCE, invocation: undefined } },
      { usage: { totalTokens: 123, durationMs: 46 } },
      { usage: { totalTokens: 123, toolUses: 8 } },
      { usage: { totalTokens: Number.MAX_SAFE_INTEGER + 1 } },
      { usage: { totalTokens: 123, raw: "ignored" } },
    ]) {
      const file = treeFile(p, { ...payload, ...over });
      const res = usage(p, 1, ["--usage-file", file, "--chain", chain]);
      assert.equal(res.status, 1, JSON.stringify(over) + res.stdout);
      assert.deepEqual(snapshot(p.changeDir), before);
    }
    const file = treeFile(p, payload);
    for (const extra of [["--tokens", "123"], ["--tool-uses", "7"], ["--duration-ms", "45"]]) {
      const res = usage(p, 1, ["--usage-file", file, ...extra]);
      assert.equal(res.status, 1, res.stdout);
      assert.deepEqual(snapshot(p.changeDir), before);
    }
    assert.equal(usage(p, 1, ["--tokens", "123"]).status, 1);
    assert.deepEqual(snapshot(p.changeDir), before);
    assert.equal(usage(p, 2, ["--usage-file", file]).status, 1);
    assert.deepEqual(snapshot(p.changeDir), before);
    fs.writeFileSync(file, "x".repeat(65537));
    const oversized = usage(p, 1, ["--usage-file", file]);
    assert.equal(oversized.status, 1, oversized.stdout);
    assert.doesNotMatch(oversized.stdout, /x{20}/);
    assert.deepEqual(snapshot(p.changeDir), before);
  });

  test(`${chain}: structured late input cannot upgrade legacy attribution or fill other missing counters`, () => {
    const p = treeProject(chain);
    const log = readLogEntries(p);
    delete log[0].usageEvidence;
    writeLog(p, log);
    const payload = treePayload(p, chain);
    const file = treeFile(p, payload);
    const before = snapshot(p.changeDir);
    assert.equal(usage(p, 1, ["--usage-file", file]).status, 1);
    assert.deepEqual(snapshot(p.changeDir), before);
    log[0].usageEvidence = WAITING_EVIDENCE;
    delete log[0].usage.toolUses;
    writeLog(p, log);
    treeFile(p, { ...payload, usage: { totalTokens: 123, toolUses: 7 } });
    const missing = snapshot(p.changeDir);
    assert.equal(usage(p, 1, ["--usage-file", file]).status, 1);
    assert.deepEqual(snapshot(p.changeDir), missing);
  });

  test(`${chain}: verified zero can arrive late, but neither that total nor its evidence can be replaced`, () => {
    const p = treeProject(chain);
    const payload = treePayload(p, chain, { usage: { totalTokens: 0 } });
    const file = treeFile(p, payload);
    assert.equal(usage(p, 1, ["--usage-file", file]).status, 0);
    assert.equal(readLogEntries(p)[0].usage.totalTokens, 0);
    const before = snapshot(p.changeDir);
    for (const over of [{ usage: { totalTokens: 1 } }, { usageEvidence: { ...TREE_EVIDENCE, requestCount: 5 } }]) {
      treeFile(p, { ...payload, ...over });
      assert.equal(usage(p, 1, ["--usage-file", file]).status, 1);
      assert.deepEqual(snapshot(p.changeDir), before);
    }
  });
}


for (const { id: chain } of chains) {
  test(`${chain}: structured file redirects and archived targets refuse without changing run files`, () => {
    const p = treeProject(chain);
    const file = treeFile(p, treePayload(p, chain));
    const link = path.join(p.root, "late-redirect.json");
    fs.symlinkSync(file, link);
    const before = snapshot(p.changeDir);
    const res = usage(p, 1, ["--usage-file", link, "--chain", chain]);
    assert.equal(res.status, 1, res.stdout);
    assert.deepEqual(snapshot(p.changeDir), before);
    if (chain === "10x") {
      fs.writeFileSync(path.join(p.changeDir, "change.md"), "---\nchange_id: demo\nstatus: archived\n---\n");
      const stamped = snapshot(p.changeDir);
      assert.equal(usage(p, 1, ["--usage-file", file]).status, 1);
      assert.deepEqual(snapshot(p.changeDir), stamped);
    } else {
      const target = chainFixture("openspec").moveToArchive(p);
      const archived = snapshot(target);
      assert.equal(usage(p, 1, ["--usage-file", file, "--chain", chain]).status, 1);
      assert.deepEqual(snapshot(target), archived);
    }
  });
}
