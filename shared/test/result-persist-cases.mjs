import assert from "node:assert/strict";
import path from "node:path";
import { run, gitAvailable, gitEnv, readLogEntries } from "./helpers.mjs";
import { transcriptEnv, transcriptFixture } from "./claude-helpers.mjs";
import { chainFixture } from "./chains.mjs";

export const GOAL = "Add a retry counter to the status output so the report shows how often each step ran again";
export const skip = !gitAvailable() && "git is not available";

export const resultPath = p => path.join(p.agentDir, "last-result.json");
export const executedEntries = p => readLogEntries(p).filter(e => !e.skipped);

export function projectFor(chain, policy = {}) {
  return chainFixture(chain).makeProject({ policy });
}

export function start(p, chain, { env = {}, flags = [] } = {}) {
  const res = run(p, ["init", p.id, "--goal", GOAL, "--chain", chain, ...flags], { env: { ...gitEnv(p), ...env } });
  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.equal(res.json.action, "run");
  return res.json;
}

export function output(p, chain) {
  if (chain === "10x") chainFixture("10x").freshPlan(p, chainFixture("10x").planText());
  else chainFixture("openspec").writeArtifacts(p, { proposal: true, specs: 1, tasks: { open: 1 } });
}

export function nextIn(p) {
  return run(p, ["next", p.id], { env: gitEnv(p) });
}

export const forged = {
  status: "done", note: "settled", extra: "kept", agentId: "step-agent", sessionId: "native-session", runId: "tool-root",
  invocation: { host: "claude", sessionId: "native-session", agentId: "step-agent", runId: "tool-root" },
  usage: { totalTokens: 999, durationMs: 888, toolUses: 777 }, source: "forged-source", sources: { root: "/private/forged" },
  usageEvidence: { status: "verified" }, signals: { ignored: true },
};

export function nativeDispatch(chain) {
  const project = projectFor(chain);
  const env = transcriptEnv(project);
  const action = start(project, chain, { env });
  const row = executedEntries(project)[0];
  assert.deepEqual(row.pendingCapture, { sessionId: env.CLAUDE_CODE_SESSION_ID });
  const capture = transcriptFixture({ project, chain, step: action.step, n: action.n, startedAt: row.startedAt });
  output(project, chain);
  return { project, env, capture, row };
}
