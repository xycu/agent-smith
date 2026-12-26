// Provider/host dispatch contracts through the real CLI; no external model is called.
import { loadChains } from "../../../shared/scripts/chains.mjs";
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  cleanupAll, init, run, writeOverride, writeResult, readLogEntries, readMetaFile, writeMetaFile, writeLog,
  entry,
} from "../../../shared/test/helpers.mjs";
import { providerOf, policyProblems, pluginPolicy } from "../../../shared/scripts/state.mjs";
import { makeProject } from "./fixture.mjs";

await loadChains();

after(cleanupAll);

const DEFAULT = pluginPolicy();
const PRESET = JSON.parse(fs.readFileSync(new URL("../../../shared/codex-policy.json", import.meta.url), "utf8"));
const GPT = { ...PRESET, codex: { profile: "fixture-git-profile", permissions: "fixture-grant" } };

test("the GPT overlay preserves all eight tier/effort positions without changing Claude defaults", () => {
  assert.deepEqual(Object.keys(PRESET), ["ladder"]);
  assert.deepEqual(PRESET.ladder.map((r) => r.effort), DEFAULT.ladder.map((r) => r.effort));
  assert.deepEqual(PRESET.ladder.map((r) => r.model), [
    "luna", "sol", "sol", "sol",
    "astra", "astra", "astra", "astra",
  ]);
  assert.equal(PRESET.ladder.every((r) => r.provider === "openai"), true);
  assert.deepEqual(DEFAULT.ladder.map((r) => r.model), ["haiku", "sonnet", "sonnet", "sonnet", "opus", "opus", "opus", "opus"]);
  assert.equal(DEFAULT.ladder.every((r) => providerOf(r) === "claude"), true);
  assert.deepEqual(DEFAULT.codex, { profile: null, permissions: null });
  assert.equal(policyProblems({ ...DEFAULT, ...GPT }), null);
  for (const permissions of [null, "orchestrate"]) {
    assert.equal(policyProblems({ ...DEFAULT, ...PRESET, codex: { profile: null, permissions } }), null);
  }
  for (const permissions of ["a.b", ":workspace", "", 42]) {
    assert.match(policyProblems({ ...DEFAULT, ...PRESET, codex: { profile: null, permissions } }), /codex\.permissions/);
  }
  assert.equal(policyProblems({ ...DEFAULT, ...PRESET }), null);
  assert.equal(policyProblems({ ...DEFAULT, ...PRESET, codex: undefined }), null);
});

test("a mixed ladder is supported under Claude without guessing providers from model names", () => {
  const ladder = DEFAULT.ladder.map((r, i) => i < 4 ? { ...r, provider: "openai" } : r);
  const p = makeProject({ policy: { ladder } });
  writeMetaFile(p, { id: p.id, goal: "fix typo" });
  const first = init(p, "fix typo");
  assert.equal(first.json.action, "run", first.stdout);
  assert.equal(first.json.provider, "openai");
    assert.equal(Object.hasOwn(first.json, "agent"), false);
  assert.equal(first.json.model, "sonnet", "model spelling must not choose a provider");
  assert.equal(first.json.host, "claude");
  assert.equal(first.json.profile, null);
});

test("mixed replacements keep ordinal gaps, provider-specific effort floors and shipped fallback rungs", () => {
  const ladder = DEFAULT.ladder.map((r, i) => i === 2 ? { model: "custom", effort: "high", provider: "openai" } : r);
  const steps = { plan: { baseTier: 2, minTier: 2, maxTier: 2 } };
  for (const [mode, provider, model] of [["codex", "openai", "custom"], ["claude", "claude", "sonnet"]]) {
    const p = makeProject({ policy: { ladder, steps } });
    const action = init(p, "fix typo", ["--rigor=standard", `--provider-mode=${mode}`]).json;
    assert.equal(action.provider, provider);
    assert.equal(action.model, model);
    assert.equal(action.effort, "high");
    assert.equal(readLogEntries(p).at(-1).tier, provider === "claude" ? 3 : 2);
  }
  const p = makeProject({ policy: { ladder: [...ladder, DEFAULT.ladder[7], PRESET.ladder[7]] } });
  const broken = init(p, "fix typo", ["--provider-mode=split"]);
  assert.equal(broken.json.action, "halt");
  assert.match(broken.json.reason, /Step plan uses openai.*ladder\[8\]/);
  assert.equal(fs.existsSync(p.agentDir), false);
});

test("late usage attaches to a recorded step after its provider ladder shrinks", () => {
  const p = makeProject({ policy: GPT });
  const first = init(p, "fix typo", ["--provider-mode=codex"]).json;
  writeResult(p, { status: "failed", note: "fixture" });
  assert.equal(run(p, ["next", p.id]).json.action, "run");
  writeOverride(p, { ladder: [PRESET.ladder[0]] });
  const late = run(p, ["usage", p.id, String(first.n), "--tokens=15"]);
  assert.equal(late.json.attached, true, late.stdout);
  assert.equal(readLogEntries(p).find((e) => e.n === first.n).usage.totalTokens, 15);
});

test("provider profile participates in provenance and drift tracking", () => {
  const p = makeProject({ policy: GPT });
  init(p, "fix typo", ["--host", "codex"]);
  const original = readMetaFile(p).provenance.sections.codex;
  writeOverride(p, { ...GPT, codex: { profile: "new-profile" } });
  writeResult(p, { status: "failed", note: "fixture" });
  const next = run(p, ["next", p.id]);
  assert.equal(next.json.action, "run", next.stdout);
  const meta = readMetaFile(p);
  assert.equal(meta.provenance.sections.codex, original, "provenance record is immutable");
  assert.ok(meta.provenance.drift.includes("codex"));
  assert.equal(next.json.profile, "new-profile");
});

function comparisonSide(provider, tokens, policy = null) {
  const p = makeProject({ policy });
  writeLog(p, [entry(1, "implement", { ...(provider ? { provider } : {}), usage: { totalTokens: tokens } })]);
  writeMetaFile(p, { id: p.id, goal: "fixture", outcome: { action: "done" } });
  return p;
}

test("comparison pins provider identity and adds provider aggregates without removing legacy keys", () => {
  const baseline = comparisonSide("openai", 20);
  const routed = comparisonSide(null, 10, { prices: { usdPerMillionTokens: { sonnet: 1000000 } } });
  const args = ["compare", routed.id, "--baseline", baseline.root];
  const pinned = run(routed, args);
  assert.equal(pinned.json.pinned, false);
  assert.ok(pinned.json.reasons.includes("baseline-not-pinned"));
  const compared = run(routed, [...args, "--unpinned"]);
  assert.equal(compared.json.comparable, true, compared.stdout);
  assert.deepEqual(compared.json.baseline.tokens.byModel, { sonnet: 20 });
  assert.deepEqual(compared.json.baseline.tokens.byProviderModel, { "openai/sonnet": 20 });
  assert.deepEqual(compared.json.routed.tokens.byProviderTier, { "claude/sonnet/high": 10 });
  assert.deepEqual(compared.json.baseline.cost.byProviderModel, { "openai/sonnet": 20 });
  assert.ok(compared.json.warnings.includes("cross-provider-raw-tokens"));
  const markdown = run(routed, [...args, "--unpinned", "--format", "md"]);
  assert.match(markdown.stdout, /not normalized for tokenizer work or billing/);
});
