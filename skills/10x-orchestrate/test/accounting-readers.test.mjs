// Hand-authored protocol fixtures through real producers and router intake; no live-host qualification.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { cleanupAll, entry, skipEntry, writeMetaFile, run, readReportFile } from "../../../shared/test/helpers.mjs";
import { unavailableEvidence } from "../../../shared/scripts/usage.mjs";
import { estimateCost } from "../../../shared/scripts/state.mjs";
import {
  TREE, measured, omitted, fixture, status, compare, native,
} from "../../../shared/test/accounting-readers-cases.mjs";

after(cleanupAll);
const TRANSCRIPT = { ...TREE, status: "transcript", source: "claude-transcript", hostVersion: "2.1.323",
  invocation: { host: "claude", sessionId: "session", agentId: "agent", runId: "tool" }, reconciliation: "transcript-messages" };

test("coverage distinguishes equal figures with verified and legacy scope without rewriting the ledger", () => {
  const verified = fixture([measured(1, 100)]);
  const legacy = fixture([entry(1, "plan", { usage: { totalTokens: 100 } })]);
  for (const [project, scope] of [[verified, "verified"], [legacy, "legacy"]]) {
    const bytes = fs.readFileSync(path.join(project.agentDir, "run.jsonl"));
    const json = status(project);
    assert.equal(json.tokens.total, 100);
    assert.equal(json.usageCoverage[scope], 1);
    assert.equal(json.steps[0].tokenScope, scope);
    assert.equal(json.groupingScope, "enclosing-dispatch");
    assert.deepEqual(fs.readFileSync(path.join(project.agentDir, "run.jsonl")), bytes);
  }
  const differentScope = compare(verified, legacy);
  assert.equal(differentScope.comparable, false);
  assert.ok(differentScope.reasons.includes("usage-scope-mismatch"));
  assert.equal(differentScope.dropPercent, null);
  assert.equal(compare(verified).comparable, true);
  const old = compare(legacy);
  assert.equal(old.comparable, true);
  assert.equal(old.dropPercent, 0);
  assert.ok(old.warnings.includes("legacy-usage-scope"));
  assert.match(compare(legacy, legacy, "10x", ["--format", "md"]), /Legacy token figures have unverified scope/);
});

test("transcript totals retain routing costs and report their scope without a savings verdict", () => {
  const zero = measured(1, 0, { usageEvidence: TRANSCRIPT });
  const positive = measured(2, 1000000, { usageEvidence: TRANSCRIPT, ok: false, result: { status: "failed" } });
  const observed = fixture([zero, positive]);
  const verified = fixture([measured(1, 10)]);
  const mixed = fixture([zero, entry(2, "plan", { usage: { totalTokens: 7 } }),
    entry(3, "plan", { usageEvidence: unavailableEvidence("missing-source", TRANSCRIPT) })]);
  const json = status(observed);
  assert.equal(json.steps[0].tokenScope, "transcript");
  assert.deepEqual(json.tokens, { total: 1000000, stepsWithFigures: 2 });
  assert.equal(json.cost.usd, 6);
  assert.equal(json.cost.scope, "enclosing-dispatch-routing-rate");
  const report = readReportFile(observed);
  assert.match(report.split("Goal:")[0], /Transcript figures can undercount/);
  assert.match(report, /Transcript: 2/);
  assert.match(report, /routing-rate approximation/);
  assert.deepEqual(status(mixed).usageCoverage, { verified: 0, transcript: 1, legacy: 1, unavailable: 1, missing: 1 });
  assert.match(readReportFile(mixed), /Claude transcript usage source unavailable/);
  for (const [baseline, routed, reason, total] of [
    [observed, observed, "transcript-usage-scope", 1000000],
    [observed, verified, "usage-scope-mismatch", 10],
    [mixed, mixed, "usage-scope-mismatch", 7],
  ]) {
    const bytes = fs.readFileSync(path.join(routed.agentDir, "run.jsonl"));
    for (const flags of [[], ["--unpinned"]]) {
      const pair = compare(routed, baseline, "10x", flags);
      assert.equal(pair.comparable, false);
      assert.equal(pair.dropPercent, null);
      assert.equal(pair.verdict, "not comparable");
      assert.ok(pair.reasons.includes(reason));
      assert.equal(pair.routed.tokens.byProviderModel["claude/sonnet"], total);
      const md = compare(routed, baseline, "10x", [...flags, "--format", "md"]);
      assert.match(md, /Verdict: not comparable/);
      assert.match(md, /Transcript figures can undercount/);
      assert.ok(md.includes(reason));
    }
    assert.deepEqual(fs.readFileSync(path.join(routed.agentDir, "run.jsonl")), bytes);
  }
});

test("mixed and unavailable coverage keeps measured zero, labels subtotals, and excludes skipped usage", () => {
  const project = fixture([measured(1, 0), omitted(2), entry(3, "plan", { usage: { totalTokens: 5 } }),
    skipEntry("research", 3, { usage: { totalTokens: 888 }, usageEvidence: TREE })]);
  const json = status(project);
  assert.deepEqual(json.usageCoverage, { verified: 1, transcript: 0, unavailable: 1, legacy: 1, missing: 1 });
  assert.deepEqual(json.tokens, { total: 5, stepsWithFigures: 2 });
  assert.equal(json.steps[0].usage.totalTokens, 0);
  assert.equal(json.steps[1].usage.totalTokens, undefined);
  assert.equal(json.steps[1].usage.durationMs, 3);
  assert.equal(json.cost.withFigures, 2);
  const report = readReportFile(project);
  assert.match(report, /\| 0 \|/);
  assert.match(report, /Tokens: 5 .*subtotal/);
  assert.match(report, /Verified observed host usage: 1 · Unavailable: 1 · Legacy\/unverified scope: 1 · Missing figures: 1/);
  assert.match(report, /incomplete-capture/);
  assert.match(report, /routing-rate approximation/);
  assert.doesNotMatch(report, /999|888/);
  const pair = compare(project);
  assert.ok(pair.reasons.includes("usage-scope-mismatch"));
  assert.ok(pair.reasons.includes("usage-incomplete:routed"));
  const md = compare(project, project, "10x", ["--format", "md"]);
  assert.match(md, /Token total for routed is a subtotal/);
  assert.match(md, /Unavailable routed step 2: incomplete-capture/);
});

test("the report header groups settled usage limitations by source and reason", () => {
  const project = fixture([
    measured(1, 0),
    entry(2, "plan", { usage: { totalTokens: 5 } }),
    entry(3, "plan", { usageEvidence: native("capture-disabled") }),
    entry(4, "plan", { usageEvidence: native("capture-disabled") }),
    entry(5, "plan", { usageEvidence: native("incomplete-capture"), usage: { durationMs: 2 } }),
    entry(6, "plan", { usageEvidence: native("missing-source") }),
    omitted(7, "missing-source"),
    omitted(8, "unsupported-host"),
    entry(9, "plan", { result: undefined, usageEvidence: native("capture-disabled") }),
    entry(10, "plan", { provider: "openai", usageEvidence: native("capture-disabled") }),
    skipEntry("research", 10, { result: {}, usageEvidence: native("capture-disabled") }),
  ]);
  assert.deepEqual(status(project).tokens, { total: 5, stepsWithFigures: 2 });
  const report = readReportFile(project);
  const header = "Token capture limitations: Native Claude token capture was off (2 steps) · Claude usage source unavailable (1 step) · " +
    "Codex usage source unavailable (1 step) · Codex version unqualified for token accounting (1 step)";
  assert.ok(report.startsWith(`# Run report: ${project.id}\n\n${header}\n\nGoal: `), report);
  assert.equal(report.match(/^Token capture limitations:/gm)?.length, 1);
  assert.match(report, /^- Step 5 plan: incomplete-capture — The captured records do not prove complete invocation coverage\.$/m);
  assert.match(report, /^- Step 6 plan: missing-source — The required host usage source is unavailable\.$/m);
  assert.match(report, /^- Step 8 plan: unsupported-host — The host version is not qualified for accounting\.$/m);
});

test("conflicting transcript versions appear in per-step coverage with the normalized explanation", () => {
  const usageEvidence = unavailableEvidence("version-conflict", { ...TRANSCRIPT, hostVersion: "unknown" });
  const project = fixture([entry(1, "plan", { usageEvidence: { ...usageEvidence, explanation: "caller text" } })]);
  const [step] = status(project).steps;
  assert.equal(step.usageEvidence.explanation, "The transcript records disagree on the host version.");
  assert.equal(step.collectorInput, undefined);
  const report = readReportFile(project);
  assert.match(report, /^- Step 1 plan: version-conflict — The transcript records disagree on the host version\.$/m);
  assert.doesNotMatch(report, /^Token capture limitations:/m);
});

test("plain status forwards only a completed native invocation with a qualified version", () => {
  const evidence = unavailableEvidence("incomplete-capture", TRANSCRIPT);
  const project = fixture([
    entry(1, "plan", { usageEvidence: evidence }),
    entry(2, "plan", { usageEvidence: { ...evidence, hostVersion: "2.1.310" } }),
    entry(3, "plan", { usageEvidence: { ...evidence, invocation: undefined } }),
    entry(4, "plan", { usageEvidence: evidence, result: undefined }),
    entry(5, "plan", { usageEvidence: evidence, provider: "openai" }),
    entry(6, "plan", { usageEvidence: { ...evidence, source: "unknown" } }),
    entry(7, "plan", { usageEvidence: { ...evidence, invocation: { ...evidence.invocation, agentId: "bad:agent" } } }),
  ]);
  const inputs = () => run(project, ["status", project.id]).json.steps.filter(row => row.collectorInput);
  assert.deepEqual(inputs().map(row => row.n), [1]);
  writeMetaFile(project, { host: "codex" });
  assert.deepEqual(inputs(), []);
  writeMetaFile(project, "{broken");
  assert.deepEqual(inputs(), []);
});

test("no figures render as missing while an explicit verified zero renders as zero", () => {
  const missing = fixture([omitted(1)]);
  status(missing);
  assert.match(readReportFile(missing), /Tokens: - \(figures for 0 of 1/);
  const missingMd = compare(missing, missing, "10x", ["--format", "md"]);
  assert.match(missingMd, /\| Tokens \| - \(0 of 1\) \| - \(0 of 1\) \|/);
  const zero = fixture([measured(1, 0)]);
  status(zero);
  assert.match(readReportFile(zero), /Tokens: 0 \(figures for 1 of 1/);
  assert.match(compare(zero, zero, "10x", ["--format", "md"]), /\| Tokens \| 0 \(1 of 1\) \| 0 \(1 of 1\) \|/);
  assert.ok(compare(zero).reasons.includes("baseline-total-zero"));
});

test("aggregate overflow is sticky for tokens and counters, with no selectively smaller group totals", () => {
  const big = Number.MAX_SAFE_INTEGER;
  const project = fixture([measured(1, big, { usage: { totalTokens: big, toolUses: big, durationMs: big } }),
    measured(2, 1, { usage: { totalTokens: 1, toolUses: 1, durationMs: 1 } }), measured(3, 2)]);
  const json = status(project);
  assert.deepEqual(json.tokens, { total: null, stepsWithFigures: 3 });
  assert.deepEqual(json.toolUses, { total: null, stepsWithFigures: 2 });
  assert.deepEqual(json.durationMs, { total: null, stepsWithFigures: 2 });
  assert.match(readReportFile(project), /Tokens: unavailable \(overflow\)/);
  const pair = compare(project);
  assert.ok(pair.reasons.includes("usage-overflow:routed"));
  assert.equal(pair.routed.tokens.byModel.sonnet, null);
  assert.equal(pair.routed.tokens.byTier["sonnet/high"], null);
  assert.equal(pair.routed.tokens.byProviderModel["claude/sonnet"], null);
  assert.equal(pair.routed.tokens.byProviderTier["claude/sonnet/high"], null);
  assert.match(compare(project, project, "10x", ["--format", "md"]), /sonnet - \(overflow\)/);
});

test("model grouping retains prototype-shaped aliases as ordinary own keys", () => {
  const project = fixture([measured(1, 3, { model: "__proto__" }), measured(2, 4, { model: "constructor" })]);
  const pair = compare(project, project, "10x", ["--unpinned"]);
  assert.equal(Object.hasOwn(pair.routed.tokens.byModel, "__proto__"), true);
  assert.equal(pair.routed.tokens.byModel.__proto__, 3);
  assert.equal(pair.routed.tokens.byModel.constructor, 4);
});

test("cost preserves ordinary legacy arithmetic and rejects unavailable token claims", () => {
  const tokens = 9_007_199_254_740_991;
  const price = 6.7;
  const result = estimateCost([entry(1, "plan", { usage: { totalTokens: tokens } }), omitted(2)],
    { usdPerMillionTokens: { sonnet: price } });
  assert.equal(result.usd, (tokens * price) / 1e6);
  assert.equal(result.withFigures, 1);
  assert.equal(result.priced, 1);
  assert.equal(result.perEntry[2], null);
  const overflow = estimateCost([measured(1, tokens)], { usdPerMillionTokens: { sonnet: Number.MAX_VALUE } });
  assert.equal(overflow.usd, null);
  assert.equal(overflow.perEntry[1], null);
  const recoverable = estimateCost([measured(1, 1_000_000)], { usdPerMillionTokens: { sonnet: Number.MAX_VALUE } });
  assert.equal(recoverable.usd, Number.MAX_VALUE);
});

test("cost overflow is unavailable throughout JSON and Markdown, while routing groups use the enclosing model", () => {
  const project = fixture([measured(1, 1_000_000), measured(2, 1_000_000)],
    { policy: { prices: { usdPerMillionTokens: { sonnet: Number.MAX_VALUE } } } });
  assert.equal(status(project).cost.usd, null);
  assert.match(readReportFile(project), /Cost \(estimate\): - \(aggregate unavailable\).*routing-rate approximation/);
  const pair = compare(project);
  assert.equal(pair.routed.cost.usd, null);
  assert.equal(pair.routed.cost.byModel.sonnet, null);
  assert.equal(pair.routed.cost.byProviderModel["claude/sonnet"], null);
  assert.equal(pair.routed.cost.scope, "enclosing-dispatch-routing-rate");
  assert.equal(pair.routed.tokens.byModel.sonnet, 2_000_000);
  const md = compare(project, project, "10x", ["--format", "md"]);
  assert.match(md, /Cost by model, routed: sonnet -/);
  assert.match(md, /child usage can be priced at the enclosing dispatch rate/);
});
