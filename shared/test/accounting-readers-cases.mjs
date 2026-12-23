import assert from "node:assert/strict";
import { entry, writeLog, writeMetaFile, run } from "./helpers.mjs";
import { unavailableEvidence } from "../scripts/usage.mjs";
import { chainFixture } from "./chains.mjs";

export const PRICES = { prices: { usdPerMillionTokens: { sonnet: 6 } } };
export const TREE = { schemaVersion: 1, status: "verified", scope: "step-tree", source: "codex-rollout", hostVersion: "0.169.0",
  invocation: { host: "codex", rootThreadId: "root", rootTurnId: "turn" }, sessionCount: 2,
  requestCount: 4, reconciliation: "response-snapshot" };
export const measured = (n, totalTokens, over = {}) => entry(n, "plan", { usage: { totalTokens }, usageEvidence: TREE, ...over });
export const omitted = (n, reason = "incomplete-capture") => entry(n, "plan", { usage: { totalTokens: 999, durationMs: 3 },
  usageEvidence: unavailableEvidence(reason, TREE) });
export function fixture(entries, { chain = "10x", policy = PRICES, host = "claude" } = {}) {
  const project = chainFixture(chain).makeProject({ policy });
  writeLog(project, entries);
  writeMetaFile(project, { id: project.id, goal: "fixture", host, baseSha: "a".repeat(40),
    rigor: { level: "standard" }, outcome: { action: "done" }, ...(chain === "openspec" ? { chain } : {}) });
  return project;
}
export function status(project, chain = "10x") {
  const result = run(project, ["status", project.id, "--report", "--chain", chain]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.json;
}
export function compare(routed, baseline = routed, chain = "10x", extra = []) {
  const result = run(routed, ["compare", routed.id, "--baseline", baseline.root, "--routed", routed.root,
    "--chain", chain, ...extra]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return extra.includes("md") ? result.stdout : result.json;
}

export const native = (reason) => unavailableEvidence(reason, { source: "claude-native", hostVersion: "2.1.323" });
