import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { buildRecord, recordBytes, recordDetails, recordPath, routerEvidenceReady, sessionNotes, summaryMarkdown, validateRecord } from "../live-kpi.mjs";
import { removeTree } from "../../skills/10x-pipeline/scripts/remove-tree.mjs";

const privateText = "SECRET-private-toolkit-content";
const privateCommit = "f".repeat(40);
const identity = { runId: "1901", runAttempt: "2", sourceCommit: "ab".repeat(20), chain: "10x", providerMode: "claude" };

function fixture(t, config = {}) {
  const scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "as-kpi-reader-")));
  t.after(() => removeTree(scratch));
  const runRoot = path.join(scratch, "worktree");
  const input = { ...identity, toolkitCommit: privateCommit, runRoot, streamFile: path.join(scratch, "stream"), ...config };
  const directory = path.join(runRoot, input.chain === "10x" ? "context" : "openspec", "changes/collapse-dashes/agent-smith");
  fs.mkdirSync(directory, { recursive: true });
  const meta = { id: "collapse-dashes", host: "claude", providerMode: input.providerMode, rigor: { requested: "lean", level: "lean" },
    ...(input.chain === "openspec" ? { chain: input.chain } : {}), outcome: { action: "done", reason: privateText } };
  const saveMeta = () => fs.writeFileSync(path.join(directory, "meta.json"), JSON.stringify(meta));
  const saveLog = rows => fs.writeFileSync(path.join(directory, "run.jsonl"), rows.map(r => JSON.stringify(r) + "\n").join(""));
  const stream = (...events) => fs.writeFileSync(input.streamFile, events.map(e => JSON.stringify(e) + "\n").join(""));
  saveMeta();
  return { input, directory, meta, saveMeta, saveLog, stream };
}

function step(n, stepName, provider = "claude") {
  return { n, step: stepName, provider, model: provider === "claude" ? "sonnet" : "sol", effort: "high", rigor: "lean",
    startedAt: 1000 * n, finishedAt: 1000 * n + 82,
    result: { note: privateText, ...(provider === "openai" ? { resolvedModel: "gpt-6.2-sol" } : {}) },
    ok: true, template: stepName,
    tierWhy: "base 2", reason: privateText };
}

function summary(config, steps, total, measured, coverage) {
  return { change: "collapse-dashes", host: "claude", providerMode: config.providerMode,
    ...(config.chain === "openspec" ? { openspec: { planningComplete: true } } : {}),
    rigor: "lean", steps, usageCoverage: { verified: 0, transcript: 0, legacy: 0, unavailable: 0, missing: 0, ...coverage },
    tokens: { total, stepsWithFigures: measured }, report: privateText };
}

const ask = { type: "assistant", message: { content: [
  { type: "tool_use", name: "AskUserQuestion", id: "a", input: privateText },
  { type: "text", text: "AskUserQuestion permission_denied" },
] } };
const deny = { type: "permission_denied", tool_use_id: "b", reason: privateText };

test("Claude session, router cost, wall clocks and partial step coverage retain distinct scopes", t => {
  const { input, saveLog, stream } = fixture(t);
  const first = { ...step(1, "plan"), usage: { totalTokens: 180, durationMs: 9 },
    usageEvidence: { schemaVersion: 1, scope: "step-tree", status: "transcript", source: "claude-transcript", hostVersion: "2.1.311",
      invocation: { host: "claude", sessionId: "s", agentId: "a", runId: "r" }, sessionCount: 1,
      requestCount: 1, reconciliation: "transcript-messages" } };
  const second = { ...step(2, "plan-review"), usageEvidence: { schemaVersion: 1, scope: "step-tree", status: "unavailable",
    source: "claude-transcript", hostVersion: "2.1.311", reason: "missing-source" } };
  const skipped = { skipped: true, step: "score", reason: privateText };
  saveLog([skipped, first, second]);
  const status = summary(input, [{ ...second, tokenScope: "unavailable", cost: null }, skipped,
    { ...first, tokenScope: "transcript", cost: 0.004 }], 180, 1, { transcript: 1, unavailable: 1, missing: 1 });
  status.cost = { currency: "USD", rate: "blended", usd: 0.004, priced: 1, withFigures: 1 };
  stream(ask, ask, deny, { type: "result", duration_ms: 444, num_turns: 3, total_cost_usd: 1.01, permission_denials: [], result: privateText,
    modelUsage: { "claude-sonnet-5-5": { inputTokens: 10, outputTokens: 5, cacheReadInputTokens: 100, cacheCreationInputTokens: 20, costUSD: 1.01 },
      [privateText]: { inputTokens: 1, costUSD: 9 } } });
  const record = buildRecord({ ...input, status, hostElapsedMs: 611, exitCode: 0, acceptance: "fail", failureStage: "acceptance" });
  assert.deepEqual(record.evidence, { meta: "ok", log: "ok", status: "ok", stream: "ok" });
  assert.equal(record.hostElapsedMs, 611);
  assert.deepEqual(record.session, { durationMs: 444, turns: 3, models: [{ model: "claude-sonnet-5-5", tokens: 135, usd: 1.01 }] });
  assert.equal(record.hostModel, null);
  assert.match(recordDetails(record), /- Host: model CLI default, effort CLI default;.*\n- Session cost by model: claude-sonnet-5-5 135 tokens \$1\.0100\n/);
  assert.deepEqual(record.costs, { claudeSessionUsd: 1.01, allProvidersActualUsd: 1.01, routingEstimateUsd: 0.004, pricedSteps: 1, stepsWithFigures: 1 });
  assert.deepEqual(record.steps.map(s => [s.step, s.wallMs, s.tokens, s.tokenScope, s.routingUsd]),
    [["plan", 82, 180, "transcript", 0.004], ["plan-review", 82, null, "unavailable", null]]);
  assert.deepEqual(record.tokens, { total: 180, measuredSteps: 1, executedSteps: 2, coverage: status.usageCoverage });
  assert.equal(record.retries.skipped, 1);
  assert.equal(buildRecord({ ...input, status: { ...status, cost: { ...status.cost, priced: 0 } } }).evidence.status, "malformed");
  assert.throws(() => validateRecord({ ...record, costs: { ...record.costs, pricedSteps: 0 } }, input));
  assert.deepEqual(record.interactions, { asks: 1, permissionDenials: 0, scope: "claude-stream", completeness: "outer-session", childVisibility: "partial" });
  assert.equal(record.router.action, "done");
  assert.equal(record.failureStage, "acceptance");
  assert.equal(record.acceptance, "fail");
  assert.match(record.toolkitRevisionSha256, /^[0-9a-f]{64}$/);
  for (const marker of [privateText, privateCommit, input.runRoot]) assert.equal(recordBytes(record).includes(marker), false);
});

test("Codex zero measured usage, duplicate structured denials and unfinished stream", t => {
  const { input, saveLog, stream, meta, saveMeta } = fixture(t, { providerMode: "codex", chain: "openspec" });
  const entry = { ...step(1, "os-apply", "openai"), usage: { totalTokens: 0 },
    usageEvidence: { schemaVersion: 1, scope: "step-tree", status: "verified", source: "codex-rollout", hostVersion: "0.169.0",
      invocation: { host: "codex", rootThreadId: "t", rootTurnId: "r" }, sessionCount: 1, requestCount: 0, reconciliation: "response-snapshot" },
    signals: { needsHuman: privateText }, ok: false, finishedAt: 995 };
  meta.outcome = { action: "halt", reason: "Step 1 (os-apply) needs a human: " + privateText };
  saveMeta();
  saveLog([entry]);
  const hook = { type: "system", subtype: "hook_response", hook_event: "PreToolUse", uuid: "hook-1",
    stdout: JSON.stringify({ hookSpecificOutput: { permissionDecision: "deny", permissionDecisionReason: privateText } }) };
  stream(ask, ask, deny, deny, hook, hook);
  fs.appendFileSync(input.streamFile, '{"type":');
  const status = summary(input, [{ ...entry, tokenScope: "verified" }], 0, 1, { verified: 1 });
  const record = buildRecord({ ...input, status, exitCode: 0 });
  assert.equal(record.toolkitRevisionSha256, null);
  assert.equal(record.evidence.stream, "truncated");
  assert.deepEqual(record.interactions, { asks: 1, permissionDenials: 2, scope: "claude-stream", completeness: "partial", childVisibility: "partial" });
  assert.deepEqual(record.router, { action: "halt", haltReason: "owner", ownerHalt: true });
  assert.deepEqual([record.tokens.total, record.tokens.measuredSteps, record.steps[0].tokens], [0, 1, 0]);
  assert.equal(record.steps[0].model, "sol");
  assert.equal(Object.hasOwn(record.steps[0], "resolvedModel"), false);
  assert.equal(record.steps[0].wallMs, null);
  assert.equal(record.costs.allProvidersActualUsd, null);
  assert.ok(!recordBytes(record).includes(privateText));
});

test("split retry indicators follow recorded reasons, independent of repeated implementation phases", t => {
  const { input, saveLog, stream } = fixture(t, { providerMode: "split" });
  const rows = [step(1, "plan", "openai"), step(2, "plan-review"), step(3, "implement", "openai"),
    step(4, "implement", "openai"), step(5, "implement", "openai")];
  Object.assign(rows[2], { phase: 1, neutralRetries: [{ note: privateText }], rolledBack: "abc", ok: false });
  Object.assign(rows[3], { phase: 1, tierWhy: "base 3, +1 for 1 failed attempt(s), floor high (tier 3)", template: "implement-retry", retry: ["1.1"] });
  Object.assign(rows[4], { phase: 2, tierWhy: "base 3, +2 for 3 phases" });
  saveLog(rows);
  stream({ type: "result", total_cost_usd: 2.4, permission_denials: [{ tool_use_id: "x" }] });
  const status = summary(input, rows.map(r => ({ ...r, tokenScope: "legacy" })), 0, 0, { missing: 5 });
  const record = buildRecord({ ...input, status });
  assert.deepEqual(record.retries, { neutralReruns: 1, failureRetries: 1, requestedFailureBumps: 1, executionRetryDispatches: 1, rollbacks: 1, skipped: 0 });
  assert.deepEqual([record.tokens.total, record.tokens.measuredSteps, record.tokens.executedSteps], [null, 0, 5]);
  assert.equal(record.interactions.permissionDenials, 1);
  assert.equal(record.costs.claudeSessionUsd, 2.4);
  assert.equal(record.costs.allProvidersActualUsd, null);
});

test("mismatched identities, invalid status totals and pre-launch failure remain unknown", t => {
  const { input, directory, saveLog, saveMeta, meta } = fixture(t);
  const row = step(1, "plan");
  saveLog([row]);
  assert.equal(routerEvidenceReady(input.runRoot, input.chain), true);
  const status = summary(input, [{ ...row, tokenScope: "legacy" }], 0, 0, { missing: 1 });
  for (const invalid of [
    { ...status, openspec: {} }, { ...status, change: "other" }, { ...status, providerMode: "split" },
    { ...status, steps: [{ ...status.steps[0], n: 4 }] }, { ...status, tokens: { total: 10, stepsWithFigures: 1 } },
  ]) {
    const record = buildRecord({ ...input, status: invalid });
    assert.equal(record.evidence.status, "mismatch");
    assert.equal(record.tokens, null);
  }
  meta.rigor.requested = "thorough";
  saveMeta();
  assert.equal(buildRecord({ ...input, status }).evidence.meta, "mismatch");
  assert.deepEqual(buildRecord({ ...input, status }).steps, []);
  fs.writeFileSync(path.join(directory, "meta.json"), privateText);
  assert.equal(buildRecord(input).evidence.meta, "malformed");
  const failed = buildRecord({ ...identity, failureStage: "setup", versions: { claude: privateText } });
  assert.deepEqual(failed.evidence, { meta: "missing", log: "missing", status: "missing", stream: "missing" });
  assert.deepEqual([failed.steps, failed.hostElapsedMs, failed.versions.claude, failed.interactions.asks, failed.interactions.permissionDenials], [[], null, null, null, null]);
  assert.equal(failed.router.action, null);
  assert.equal(failed.retries, null);
  assert.equal(failed.tokens, null);
});

test("unsafe sources are excluded and a host result alone never supplies router completion", t => {
  const { input, directory, saveLog, stream, meta, saveMeta } = fixture(t);
  stream({ type: "result", total_cost_usd: 0, duration_ms: 0, permission_denials: [] });
  delete meta.outcome;
  saveMeta();
  saveLog([step(1, "plan")]);
  const log = path.join(directory, "run.jsonl");
  fs.renameSync(log, log + ".private");
  fs.symlinkSync(log + ".private", log);
  assert.equal(routerEvidenceReady(input.runRoot, input.chain), false);
  const partial = buildRecord({ ...input, exitCode: 0 });
  assert.equal(partial.router.action, null);
  assert.equal(partial.evidence.log, "unsafe");
  assert.equal(partial.costs.claudeSessionUsd, 0);
  assert.equal(partial.session.durationMs, 0);
  fs.unlinkSync(log);
  for (const invalid of [{ model: privateText }, { provider: ["claude"] }, { provider: { toString: null } }]) {
    saveLog([{ ...step(1, "plan"), ...invalid }]);
    assert.equal(buildRecord(input).evidence.log, "malformed");
  }
  assert.deepEqual(buildRecord({ ...input, failureStage: "unsettled" }).router, { action: null, haltReason: null, ownerHalt: null });
});

test("publisher accepts only a closed schema and the expected artifact identity", () => {
  const record = buildRecord(identity);
  assert.equal(validateRecord(record, identity), record);
  assert.equal(recordPath(record), "runs/1901/2/10x-claude.json");
  for (const key of ["chain", "providerMode", "runId", "runAttempt"]) assert.throws(() => recordPath({ ...identity, [key]: "../1" }));
  for (const invalid of [{ ...record, runId: "2" }, { ...record, providerMode: "split" }, { ...record, schemaVersion: 3 }, { ...record, hostModel: "haiku" }, { ...record, hostEffort: "none" },
    { ...record, sourceCommit: privateText }, { ...record, prompt: privateText },
    { ...record, router: { ...record.router, note: privateText } }, { ...record, interactions: { ...record.interactions, scope: privateText } }]) {
    assert.throws(() => validateRecord(invalid, identity), /^Error: Invalid KPI record or identity$/);
  }
});

test("the job summary names denied tools and asked headers but never their inputs or text", t => {
  const { input, stream } = fixture(t);
  const ask = (id, ...headers) => ({ type: "assistant", message: { content: [{ type: "tool_use", name: "AskUserQuestion", id,
    input: { questions: headers.map(header => ({ header, question: privateText, options: [{ label: privateText }] })) } }] } });
  stream(ask("a1", "Scope", "Tests"), ask("a2", "Scope", privateText + "!"),
    { type: "result", total_cost_usd: 1, permission_denials: [{ tool_name: "Bash", tool_input: { command: privateText } },
      { tool_name: "Bash" }, { tool_name: "Write", tool_input: { file_path: privateText } }, { tool_name: privateText + " x" }] });
  const notes = sessionNotes(input.streamFile);
  assert.deepEqual(notes, { deniedTools: ["Bash", "Bash", "Write", "other"], askHeaders: ["Scope", "Tests", "Scope", "other"] });
  const record = buildRecord(input);
  assert.equal(record.interactions.asks, 2);
  const table = summaryMarkdown("t", [{ chain: "10x", providerMode: "claude", record }], notes);
  assert.match(table, /\| 2 \| 4 \|\n\nDenied tools: `Bash` ×2, `Write` ×1, `other` ×1\n\nAsked questions: `Scope` ×2, `Tests` ×1, `other` ×1\n/);
  assert.doesNotMatch(table, /SECRET/);
  assert.match(table, / \| \$1\.0000 \| /);
  const details = recordDetails(record);
  assert.match(details, /^#### Run\n\n- Versions: /m);
  assert.match(details, /- Costs: Claude session \$1\.0000, /);
  assert.match(details, /- Interactions: [a-z-]+, asks 2, denials 4\n/);
  assert.doesNotMatch(details, /SECRET/);
  assert.doesNotMatch(summaryMarkdown("t", []), /Denied tools|Asked questions/);
});
