import { loadChains } from "../scripts/chains.mjs";
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  cleanupAll, entry, run, init, writeResult, readLogEntries, readReportFile, preUpgradeDispatch,
} from "./helpers.mjs";
import { codexFixture, execute } from "./codex-helpers.mjs";
import { boundClaudeFixture, claudeUsageFixture } from "./claude-helpers.mjs";
import { claudeCaptureCheckpoint, collectClaudeUsage } from "../scripts/claude-usage.mjs";
import { chains, chainFixture } from "./chains.mjs";
import { TREE, measured, omitted, fixture, status, compare } from "./accounting-readers-cases.mjs";

await loadChains();

after(cleanupAll);

for (const { id: chain } of chains) {
  test(`${chain}: missing pending and counter-only steps do not invent legacy token figures`, () => {
    const project = fixture([measured(1, 100), entry(2, "plan", { result: undefined }),
      entry(3, "plan", { usage: { durationMs: 3 } })], { chain });
    assert.deepEqual(status(project, chain).usageCoverage, { verified: 1, transcript: 0, unavailable: 0, legacy: 0, missing: 2 });
    assert.doesNotMatch(readReportFile(project), /Legacy figures retain/);
    const pair = compare(project, project, chain);
    assert.ok(pair.reasons.includes("usage-incomplete:routed"));
    assert.ok(!pair.reasons.includes("usage-scope-mismatch"));
    assert.ok(!pair.warnings.includes("legacy-usage-scope"));
    const zero = fixture([entry(1, "plan", { usage: { totalTokens: 0 } })], { chain });
    assert.deepEqual(status(zero, chain).usageCoverage, { verified: 0, transcript: 0, unavailable: 0, legacy: 1, missing: 0 });
  });
}

// A reader fixture copies only completed entries already accepted by real router intake.
// Keep the live pending dispatch intact; the fixture has an explicit terminal outcome for compare.
function acceptedReader(project, chain) {
  return fixture(readLogEntries(project).filter(row => row.result), { chain });
}
function planned(project, chain) {
  if (chain === "openspec") chainFixture("openspec").writeArtifacts(project, { proposal: true, design: true, specs: 1, tasks: { open: 1 } });
  else chainFixture("10x").freshPlan(project, chainFixture("10x").planText());
}
for (const { id: chain } of chains) {
  for (const producer of ["codex", "claude"]) {
    test(`${chain}/${producer}: measured producer output survives real intake and legacy continuation refuses scope verdicts`, () => {
      let project, action, env = {};
      let w, capture;
      if (producer === "codex") {
        w = codexFixture(chain, { mode: {
          reply: 'RESULT: {"status":"done","note":"accounting fixture"}',
          pages: { false: { first: { data: [{ id: "child" }], nextCursor: null } } },
          rolloutUsages: { child: [{ input_tokens: 20, output_tokens: 2 }, { input_tokens: 30, output_tokens: 3 }] },
        } });
        ({ project, action, env } = w);
      } else {
        const policy = { claudeCapture: { mode: "telemetry", require: false } };
        project = chainFixture(chain).makeProject({ policy });
        const first = init(project, "fix typo", ["--chain", chain]);
        assert.equal(first.json.action, "run", first.stdout);
        action = first.json;
        preUpgradeDispatch(project);
        capture = boundClaudeFixture({ project, chain, n: action.n + 1, step: action.step });
        env = { ...capture.env, AGENT_SMITH_CLAUDE_SESSION: "" };
      }
      // Emulate a retained pre-upgrade failed attempt, then continue on the current reader/producer revision.
      writeResult(project, { status: "failed", note: "retained legacy attempt", usage: { totalTokens: 7 } });
      const retry = run(project, ["next", project.id, "--chain", chain], { env });
      assert.equal(retry.json.action, "run", retry.stdout);
      action = retry.json;
      planned(project, chain);
      let result;
      if (producer === "codex") {
        const produced = execute(w, action);
        assert.equal(produced.json.completed, true, produced.stdout + produced.stderr);
        result = produced.json.result;
      } else {
        assert.equal(capture.descriptor.router.step, action.step);
        const checkpoint = claudeCaptureCheckpoint(env);
        const returned = capture.native.find(r => r.tool_use_id === "tool-root" && r.tool_response);
        Object.assign(returned.tool_response, { totalToolUseCount: 4, totalDurationMs: 50 });
        capture.write();
        result = { status: "done", note: "native fixture result", ...collectClaudeUsage({ ...capture.descriptor, checkpoint }, env) };
      }
      assert.equal(result.usageEvidence.status, "verified");
      writeResult(project, producer === "claude" ? { status: result.status, note: result.note } : result);
      const next = run(project, ["next", project.id, "--chain", chain], { env });
      assert.equal(next.status, 0, next.stdout + next.stderr);
      const accepted = readLogEntries(project).find(row => row.n === action.n);
      assert.deepEqual(accepted.usageEvidence, result.usageEvidence);
      assert.deepEqual(accepted.usage, result.usage);
      const liveStatus = status(project, chain);
      assert.ok(liveStatus.usageCoverage.verified >= 1);
      assert.match(readReportFile(project), /Verified observed host usage: 1/);
      const completed = acceptedReader(project, chain);
      const mixed = compare(completed, completed, chain, ["--unpinned"]);
      assert.equal(mixed.comparable, false);
      assert.ok(mixed.reasons.includes("usage-scope-mismatch"));
      assert.equal(mixed.routed.usageCoverage.legacy, 1);
      assert.equal(mixed.routed.usageCoverage.verified, 1);
      assert.equal(mixed.routed.tokens.total, result.usage.totalTokens + 7);
      // The same actual accepted producer row, alone, has complete verified coverage.
      const verified = fixture([accepted], { chain });
      const pair = compare(verified, verified, chain, ["--unpinned"]);
      assert.equal(pair.comparable, true, JSON.stringify(pair.reasons));
      assert.equal(pair.routed.tokens.total, result.usage.totalTokens);
      assert.equal(pair.routed.usageSteps[0].usageEvidence.sessionCount, result.usageEvidence.sessionCount);
      assert.equal(pair.routed.groupingScope, "enclosing-dispatch");
      const bytes = fs.readFileSync(path.join(completed.agentDir, "run.jsonl"));
      status(completed, chain);
      compare(completed, completed, chain, ["--unpinned", "--format", "md"]);
      assert.deepEqual(fs.readFileSync(path.join(completed.agentDir, "run.jsonl")), bytes);
    });
  }
}

for (const { id: chain } of chains) {
  for (const enabled of [false, true]) {
    test(`${chain}: native capture ${enabled ? "on" : "off"} appears in the terminal report and status rebuild`, () => {
      const policy = { claudeCapture: { mode: "telemetry", require: false } };
      const project = chain === "openspec"
        ? chainFixture("openspec").makeProject({ proposal: true, specs: 1, tasks: { done: 1 }, policy })
        : chainFixture("10x").makeProject({ plan: chainFixture("10x").planText({ done: 1 }), policy });
      if (chain === "10x") chainFixture("10x").freshReview(project, "plan-review");
      const step = chain === "openspec" ? "os-verify" : "impl-review";
      const capture = enabled ? boundClaudeFixture({ project, chain, step }) : null;
      const env = { AGENT_SMITH_CLAUDE_CAPTURE: "", AGENT_SMITH_CLAUDE_SESSION: "", ...capture?.env };
      const dispatch = run(project, ["init", project.id, "--goal", "fix typo", "--chain", chain], { env });
      const action = dispatch.json;
      assert.equal(action?.action, "run", dispatch.stdout + dispatch.stderr);
      assert.equal(action.step, chain === "openspec" ? "os-verify" : "impl-review");
      const router = { change: project.id, chain, n: action.n, step: action.step };
      const invocation = { host: "claude" };
      let accounting;
      if (enabled) {
        const checkpoint = claudeCaptureCheckpoint(capture.env);
        capture.write();
        accounting = collectClaudeUsage({ ...capture.descriptor, invocation, checkpoint }, capture.env);
        assert.equal(accounting.usageEvidence.status, "verified");
        assert.equal(accounting.usage.totalTokens, 151);
      } else {
        accounting = collectClaudeUsage({ router, invocation }, {});
        assert.equal(accounting.usageEvidence.reason, "capture-disabled");
      }
      if (chain === "openspec") {
        chainFixture("openspec").writeArtifacts(project, { verify: "Verdict: PASS\nCritical: 0\nWarnings: 0\n\n## Critical\n\n## Warnings\n" });
      } else {
        chainFixture("10x").freshReview(project, "impl-review", { verdict: "APPROVED" });
      }
      writeResult(project, { status: "done", note: "reviewed" });
      const end = run(project, ["next", project.id, "--chain", chain], { env });
      assert.equal(end.json?.action, "done", end.stdout + end.stderr);
      const initial = readReportFile(project);
      if (enabled) {
        assert.doesNotMatch(initial, /^Token capture limitations:/m);
        assert.match(initial, /^Steps: 1 · Tokens: 151 \(figures for 1 of 1 steps\)/m);
        assert.match(initial, /^Verified observed host usage: 1 · Unavailable: 0/m);
      } else {
        assert.match(initial, /^Token capture limitations: Native Claude token capture was off \(1 step\)$/m);
        assert.match(initial, /^Steps: 1 · Tokens: - \(figures for 0 of 1 steps\)/m);
        assert.match(initial, /^- Step 1 \S+: capture-disabled — Claude token capture is off\. Run `node <absolute-plugin-scripts>\/claude-capture\.mjs`[^\n]*$/m);
      }
      fs.writeFileSync(path.join(project.root, end.json.report), "Old report\n");
      const rebuilt = status(project, chain);
      assert.deepEqual(rebuilt.steps[0].usageEvidence, accounting.usageEvidence);
      assert.equal(rebuilt.tokens.stepsWithFigures, enabled ? 1 : 0);
      assert.equal(readReportFile(project), initial);
    });
  }

  test(`${chain}: structured late evidence refreshes coverage and pricing without counting archive-only usage`, () => {
    const project = fixture([{ ...omitted(1), usage: { durationMs: 3 } }], { chain });
    assert.equal(readLogEntries(project)[0].usage.totalTokens, undefined);
    status(project, chain);
    assert.match(readReportFile(project), /Tokens: -/);
    const payload = { change: project.id, chain, n: 1, step: "plan", usage: { totalTokens: 12 }, usageEvidence: TREE };
    const file = path.join(project.root, "late-usage.json");
    fs.writeFileSync(file, JSON.stringify(payload));
    const result = run(project, ["usage", project.id, "1", "--chain", chain, "--usage-file", file]);
    assert.equal(result.status, 0, result.stdout);
    assert.match(readReportFile(project), /Tokens: 12/);
    assert.match(readReportFile(project), /Verified observed host usage: 1 · Unavailable: 0/);
    assert.match(readReportFile(project), /routing-rate approximation/);
    const accepted = fs.readFileSync(path.join(project.agentDir, "run.jsonl"));
    const capture = claudeUsageFixture({ project, chain, n: null, step: chainFixture(chain).archiveStep });
    const archive = collectClaudeUsage(capture.descriptor);
    assert.equal(archive.usage.totalTokens, 151);
    assert.equal(status(project, chain).tokens.total, 12, "archive envelope is never added to numbered usage");
    assert.deepEqual(fs.readFileSync(path.join(project.agentDir, "run.jsonl")), accepted);
    const pair = compare(project, project, chain);
    assert.equal(pair.routed.tokens.total, 12);
    assert.equal(pair.routed.usageCoverage.verified, 1);
  });
}
