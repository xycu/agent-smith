import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import policy from "../shared/policy.json" with { type: "json" };
import tenx from "../skills/10x-orchestrate/policy.json" with { type: "json" };
import codex from "../shared/codex-policy.json" with { type: "json" };
import openspec from "../skills/openspec-orchestrate/policy.json" with { type: "json" };
import { accountingFor, readBoundedFile } from "../shared/scripts/usage.mjs";

const CHANGE = "collapse-dashes";
const CHAINS = ["10x", "openspec"];
const MODES = ["claude", "codex", "split"];
const SCOPES = ["verified", "transcript", "legacy", "unavailable"];
const SOURCES = ["ok", "missing", "malformed", "mismatch", "unsafe", "limit", "truncated"];
const HALTS = ["owner", "budget", "retry-limit", "neutral-limit", "review", "unclassified"];
const FAILURES = ["setup", "launch", "timeout", "unsettled", "status", "acceptance", "host", "dry-run"];
const STEPS = { "10x": Object.keys(tenx.steps), openspec: Object.keys(openspec.steps) };
const MODELS = { claude: policy.ladder.map(r => r.model), openai: codex.ladder.map(r => r.model) };
const EFFORTS = [...new Set([...policy.ladder, ...codex.ladder].map(r => r.effort))];
// The outer claude -p session's --model alias and --effort; null keeps the CLI default.
export const HOST_MODELS = ["opus", "sonnet"];
export const HOST_EFFORTS = ["low", "medium", "high", "xhigh", "max"];
const object = v => v !== null && typeof v === "object" && !Array.isArray(v);
const integer = v => Number.isSafeInteger(v) && v >= 0;
const usd = v => Number.isFinite(v) && v >= 0;
const positive = v => integer(v) && v > 0;
const oneOf = values => v => values.includes(v);
const nullable = check => v => v === null || check(v);
const matches = re => v => typeof v === "string" && re.test(v);
const id = matches(/^[1-9][0-9]{0,19}$/);
const commit = matches(/^[0-9a-f]{40}$/);
const version = matches(/^(?:0|[1-9][0-9]{0,4})\.(?:0|[1-9][0-9]{0,4})\.(?:0|[1-9][0-9]{0,4})$/);
const as = (value, check) => check(value) ? value : null;

function requireKpi(condition) {
  if (!condition) throw new Error("Invalid KPI record or identity");
}

export function recordPath({ chain, providerMode, runId, runAttempt }) {
  requireKpi(CHAINS.includes(chain) && MODES.includes(providerMode) && id(runId) && id(runAttempt));
  return `runs/${runId}/${runAttempt}/${chain}-${providerMode}.json`;
}

// The same closed shape guards extraction and publication. All strings copied from evidence
// have a fixed vocabulary or a bounded ID/version format.
function shape(fields) {
  return value => object(value) && Object.keys(value).length === Object.keys(fields).length
    && Object.entries(fields).every(([key, check]) => Object.hasOwn(value, key) && check(value[key]));
}

const coverageShape = shape(Object.fromEntries([...SCOPES, "missing"].map(k => [k, integer])));
const stepShape = shape({
  n: positive, step: oneOf([...STEPS["10x"], ...STEPS.openspec]), provider: oneOf(Object.keys(MODELS)),
  model: oneOf([...MODELS.claude, ...MODELS.openai]), effort: oneOf(EFFORTS), rigor: oneOf(policy.rigor.levels),
  state: oneOf(["pending", "ok", "failed", "fallback"]), wallMs: nullable(integer),
  tokens: nullable(integer), tokenScope: oneOf(SCOPES), routingUsd: nullable(usd),
});
const recordShape = shape({
  schemaVersion: v => v === 2, chain: oneOf(CHAINS), providerMode: oneOf(MODES),
  host: v => v === "claude", hostModel: nullable(oneOf(HOST_MODELS)), hostEffort: nullable(oneOf(HOST_EFFORTS)), requestedRigor: v => v === "lean", sourceCommit: commit, runId: id, runAttempt: id,
  versions: shape({ claude: nullable(version), codex: nullable(version), openspec: nullable(version) }),
  toolkitRevisionSha256: nullable(matches(/^[0-9a-f]{64}$/)),
  hostElapsedMs: nullable(integer), exitCode: nullable(v => integer(v) && v <= 255),
  failureStage: nullable(oneOf(FAILURES)), acceptance: nullable(oneOf(["pass", "fail"])),
  evidence: shape(Object.fromEntries(["meta", "log", "status", "stream"].map(k => [k, oneOf(SOURCES)]))),
  router: shape({ action: nullable(oneOf(["done", "halt"])), haltReason: nullable(oneOf(HALTS)), ownerHalt: nullable(v => typeof v === "boolean") }),
  steps: v => Array.isArray(v) && v.length <= 512 && v.every(stepShape),
  tokens: nullable(shape({ total: nullable(integer), measuredSteps: integer, executedSteps: integer, coverage: coverageShape })),
  costs: shape({ claudeSessionUsd: nullable(usd), allProvidersActualUsd: nullable(usd),
    routingEstimateUsd: nullable(usd), pricedSteps: nullable(integer), stepsWithFigures: nullable(integer) }),
  retries: nullable(shape({ neutralReruns: integer, failureRetries: integer, requestedFailureBumps: integer,
    executionRetryDispatches: integer, rollbacks: integer, skipped: integer })),
  session: shape({ durationMs: nullable(integer), turns: nullable(integer),
    models: v => Array.isArray(v) && v.length <= 16 && v.every(shape({ model: matches(/^claude-[a-z0-9.-]{1,64}$/), tokens: integer, usd: nullable(usd) })) }),
  interactions: shape({ scope: v => v === "claude-stream", completeness: oneOf(["unavailable", "partial", "outer-session"]),
    childVisibility: v => v === "partial", asks: nullable(integer), permissionDenials: nullable(integer) }),
});

export function validateRecord(record, expected) {
  requireKpi(recordShape(record) && recordPath(record) === recordPath(expected));
  if (expected.sourceCommit !== undefined) requireKpi(record.sourceCommit === expected.sourceCommit);
  requireKpi(record.chain === "10x" || record.toolkitRevisionSha256 === null);
  const costs = record.costs;
  requireKpi(costs.allProvidersActualUsd === (record.providerMode === "claude" ? costs.claudeSessionUsd : null));
  requireKpi((record.router.action === "halt") === (record.router.haltReason !== null));
  requireKpi(record.router.action === null ? record.router.ownerHalt === null
    : record.router.action === "done" ? record.router.ownerHalt === false : record.router.ownerHalt !== null);
  requireKpi(record.evidence.meta === "ok" || record.router.action === null);
  requireKpi(record.evidence.log === "ok" ? record.retries !== null && record.evidence.meta === "ok"
    : record.retries === null && record.steps.length === 0);
  requireKpi((record.evidence.status === "ok") === (record.tokens !== null));
  requireKpi(record.evidence.status !== "ok" || record.evidence.log === "ok");
  const seen = new Set();
  for (const step of record.steps) {
    requireKpi(!seen.has(step.n) && STEPS[record.chain].includes(step.step) && MODELS[step.provider].includes(step.model));
    requireKpi(record.providerMode === "split" || step.provider === (record.providerMode === "codex" ? "openai" : "claude"));
    requireKpi(step.tokens !== null || step.routingUsd === null);
    requireKpi(step.tokenScope === "legacy" || (step.tokenScope === "unavailable") === (step.tokens === null));
    seen.add(step.n);
  }
  const { tokens } = record;
  if (tokens) {
    const measured = record.steps.filter(s => s.tokens !== null);
    const sum = measured.reduce((a, s) => a + s.tokens, 0);
    requireKpi(tokens.executedSteps === record.steps.length && tokens.measuredSteps === measured.length
      && tokens.total === (measured.length && integer(sum) ? sum : null)
      && tokens.coverage.missing === record.steps.length - measured.length);
    for (const scope of SCOPES) {
      requireKpi(tokens.coverage[scope] === record.steps.filter(s => s.tokenScope === scope && (scope !== "legacy" || s.tokens !== null)).length);
    }
  }
  const pricedFigures = record.steps.filter(s => s.routingUsd !== null).length;
  if (costs.pricedSteps === null) {
    requireKpi(costs.stepsWithFigures === null && costs.routingEstimateUsd === null && pricedFigures === 0);
  } else {
    requireKpi(tokens && costs.stepsWithFigures === tokens.measuredSteps && costs.pricedSteps <= tokens.measuredSteps);
    // The router counts a price even when its product or the aggregate overflows.
    requireKpi(costs.routingEstimateUsd === null ? pricedFigures <= costs.pricedSteps
      : pricedFigures > 0 && costs.pricedSteps === pricedFigures);
  }
  if (!["ok", "truncated"].includes(record.evidence.stream)) {
    requireKpi(record.interactions.completeness === "unavailable" && record.interactions.asks === null
      && record.interactions.permissionDenials === null && record.session.durationMs === null
      && record.session.turns === null && record.session.models.length === 0 && costs.claudeSessionUsd === null);
  }
  return record;
}

export function recordBytes(record) {
  return JSON.stringify(validateRecord(record, record), null, 2) + "\n";
}

const cell = v => v === null || v === undefined ? "—" : String(v);
const money = v => v === null || v === undefined ? "—" : "$" + v.toFixed(4);
const duration = ms => ms === null ? "—" : ms < 60000 ? `${Math.round(ms / 1000)}s` : `${Math.floor(ms / 60000)}m ${Math.round(ms % 60000 / 1000)}s`;
function verdict(r) {
  if (r.failureStage === "dry-run") return "dry run";
  return r.failureStage === null && r.router.action === "done" && r.acceptance === "pass" ? "pass" : "fail";
}

// Every cell comes from a validated record or a fixed configuration name, so the table carries no private evidence.
// Per-step and per-run detail for one job's summary. Every value is a closed-vocabulary or numeric record field.
export function recordDetails(r) {
  const steps = r.steps.map(s => `| ${s.n} | ${s.step} | ${s.provider} | ${s.model} | ${s.effort} | ${s.state} | ${duration(s.wallMs)} | ${cell(s.tokens)} | ${s.tokenScope} | ${money(s.routingUsd)} |`);
  const pairs = o => Object.entries(o).map(([k, v]) => `${k} ${cell(v)}`).join(", ");
  return [
    ...(steps.length ? ["#### Steps", "", "| # | Step | Provider | Model | Effort | State | Wall | Tokens | Token source | Routing USD |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |", ...steps, ""] : []),
    "#### Run", "",
    `- Versions: ${pairs(r.versions)}`,
    `- Evidence: ${pairs(r.evidence)}`,
    `- Host: model ${r.hostModel ?? "CLI default"}, effort ${r.hostEffort ?? "CLI default"}; exit ${cell(r.exitCode)}, ${duration(r.hostElapsedMs)}; session ${cell(r.session.turns)} turns, ${duration(r.session.durationMs)}`,
    `- Session cost by model: ${r.session.models.length ? r.session.models.map(m => `${m.model} ${m.tokens} tokens ${money(m.usd)}`).join("; ") : "—"}`,
    `- Router: ${cell(r.router.action)}${r.router.haltReason ? `, halt ${r.router.haltReason}` : ""}${r.router.ownerHalt ? ", owner halt" : ""}`,
    `- Tokens: ${r.tokens ? `total ${cell(r.tokens.total)}, measured ${r.tokens.measuredSteps} of ${r.tokens.executedSteps} steps; coverage ${pairs(r.tokens.coverage)}` : "—"}`,
    `- Costs: Claude session ${money(r.costs.claudeSessionUsd)}, all providers ${money(r.costs.allProvidersActualUsd)}, routing estimate ${money(r.costs.routingEstimateUsd)} (${cell(r.costs.pricedSteps)} priced of ${cell(r.costs.stepsWithFigures)} with figures)`,
    `- Retries: ${r.retries ? pairs(r.retries) : "—"}`,
    `- Interactions: ${r.interactions.completeness}, asks ${cell(r.interactions.asks)}, denials ${cell(r.interactions.permissionDenials)}`,
    `- Toolkit fingerprint: ${r.toolkitRevisionSha256 ? r.toolkitRevisionSha256.slice(0, 12) : "—"}`,
    "", "",
  ].join("\n");
}

export function summaryMarkdown(title, entries, { deniedTools = [], askHeaders = [] } = {}) {
  const head = ["Chain", "Mode", "Orchestrator", "Result", "Stage", "Router", "Acceptance", "Tokens", "Steps", "Host time", "Claude USD", "Asks", "Denials"];
  const rows = entries.map(({ chain, providerMode, record: r }) => !r
    ? [chain, providerMode, "—", "missing or rejected", ...Array(head.length - 4).fill("—")]
    : [r.chain, r.providerMode, `${r.hostModel ?? "default"} / ${r.hostEffort ?? "default"}`, verdict(r), cell(r.failureStage), cell(r.router.haltReason ? `halt: ${r.router.haltReason}` : r.router.action),
      cell(r.acceptance), cell(r.tokens?.total), r.steps.length, duration(r.hostElapsedMs), money(r.costs.claudeSessionUsd),
      cell(r.interactions.asks), cell(r.interactions.permissionDenials)]);
  const tally = names => Object.entries(Object.groupBy(names, name => name)).map(([name, list]) => `\`${name}\` ×${list.length}`).join(", ");
  const notes = [["Denied tools", deniedTools], ["Asked questions", askHeaders]].filter(([, names]) => names.length)
    .flatMap(([label, names]) => [`${label}: ${tally(names)}`, ""]);
  return [`### ${title}`, "", `| ${head.join(" | ")} |`, `|${head.map(() => " --- |").join("")}`,
    ...rows.map(row => `| ${row.join(" | ")} |`), "", ...notes, ""].join("\n");
}

function readSource(root, file, maxBytes) {
  if (!root || !file) return { code: "missing" };
  try {
    return { code: "ok", text: readBoundedFile(file, { root, maxBytes }) };
  } catch (error) {
    if (error.reason === "resource-limit") return { code: "limit" };
    // Distinguish a genuinely absent file/ancestor from a broken redirect.
    let current = root;
    try {
      if (!path.isAbsolute(root) || fs.realpathSync(root) !== root) return { code: "unsafe" };
      for (const segment of path.relative(root, file).split(path.sep)) {
        if (segment === "..") return { code: "unsafe" };
        current = path.join(current, segment);
        if (fs.lstatSync(current).isSymbolicLink()) return { code: "unsafe" };
      }
    } catch (again) {
      if (again.code === "ENOENT") return { code: "missing" };
    }
    return { code: "unsafe" };
  }
}

function routerSources(runRoot, chain) {
  const directory = path.join(runRoot ?? "", chain === "10x" ? "context" : "openspec", "changes", CHANGE, "orchestrate");
  return {
    meta: readSource(runRoot, path.join(directory, "meta.json"), 1024 * 1024),
    log: readSource(runRoot, path.join(directory, "run.jsonl"), 16 * 1024 * 1024),
  };
}

export function routerEvidenceReady(runRoot, chain) {
  requireKpi(CHAINS.includes(chain));
  const { meta, log } = routerSources(runRoot, chain);
  return meta.code === "ok" && log.code === "ok";
}

function parseMeta(source, config) {
  if (source.code !== "ok") return source;
  let meta;
  try { meta = JSON.parse(source.text); } catch { return { code: "malformed" }; }
  if (!object(meta) || !object(meta.rigor) || (meta.outcome !== undefined && !["done", "halt"].includes(meta.outcome?.action))) {
    return { code: "malformed" };
  }
  if (meta.id !== CHANGE || (meta.chain ?? "10x") !== config.chain || meta.host !== "claude"
      || meta.providerMode !== config.providerMode || meta.rigor.requested !== "lean") return { code: "mismatch" };
  return { code: "ok", value: meta };
}

function parseLog(source, config) {
  if (source.code !== "ok") return source;
  let rows;
  try { rows = source.text.trim() ? source.text.trimEnd().split("\n").map(line => JSON.parse(line)) : []; }
  catch { return { code: "malformed" }; }
  if (rows.length > 512) return { code: "limit" };
  const seen = new Set();
  for (const row of rows) {
    if (!object(row) || !STEPS[config.chain].includes(row.step)) return { code: "mismatch" };
    if (row.skipped === true) continue;
    if (!positive(row.n) || seen.has(row.n) || typeof row.provider !== "string" || !Object.hasOwn(MODELS, row.provider) || !MODELS[row.provider].includes(row.model) ||
      !EFFORTS.includes(row.effort) || !policy.rigor.levels.includes(row.rigor)) return { code: "malformed" };
    if ((row.ok !== undefined && typeof row.ok !== "boolean") || (row.result !== undefined && !object(row.result))) return { code: "malformed" };
    if (config.providerMode !== "split" && row.provider !== (config.providerMode === "claude" ? "claude" : "openai")) return { code: "mismatch" };
    seen.add(row.n);
  }
  return { code: "ok", value: rows };
}

function projectStep(row) {
  const accounting = accountingFor(row);
  return {
    n: row.n, step: row.step, provider: row.provider, model: row.model, effort: row.effort, rigor: row.rigor,
    state: !row.result ? "pending" : row.ok ? "ok" : row.fallback ? "fallback" : "failed",
    wallMs: integer(row.startedAt) && integer(row.finishedAt) && row.finishedAt >= row.startedAt ? row.finishedAt - row.startedAt : null,
    tokens: accounting.usage?.totalTokens ?? null, tokenScope: accounting.tokenScope, routingUsd: null,
  };
}

function readStatus(status, config, rows, steps, meta) {
  if (status == null) return { code: "missing" };
  if (!object(status) || !Array.isArray(status.steps) || !coverageShape(status.usageCoverage)
    || !object(status.tokens) || !integer(status.tokens.stepsWithFigures) || !nullable(integer)(status.tokens.total)) return { code: "malformed" };
  if (status.steps.some(s => !object(s) || typeof s.step !== "string")) return { code: "malformed" };
  if (!rows || status.change !== CHANGE || status.host !== "claude" || status.providerMode !== config.providerMode || status.rigor !== meta?.rigor?.level
    || (config.chain === "openspec") !== Object.hasOwn(status, "openspec") || status.steps.length !== rows.length) return { code: "mismatch" };
  const byNumber = new Map(status.steps.filter(s => object(s) && !s.skipped).map(s => [s.n, s]));
  const skipped = list => list.filter(s => s?.skipped === true).map(s => s.step).sort();
  if (byNumber.size !== steps.length || JSON.stringify(skipped(status.steps)) !== JSON.stringify(skipped(rows))) return { code: "mismatch" };
  for (const s of steps) {
    const entry = byNumber.get(s.n);
    if (!entry || ["step", "model", "provider", "effort"].some(k => entry[k] !== s[k])
        || entry.tokenScope !== s.tokenScope || (entry.usage?.totalTokens ?? null) !== s.tokens) return { code: "mismatch" };
  }
  const measuredSteps = steps.filter(s => s.tokens !== null).length;
  const total = steps.reduce((a, s) => a + (s.tokens ?? 0), 0);
  if (status.tokens.stepsWithFigures !== measuredSteps || status.tokens.total !== as(total, integer)
      || status.usageCoverage.missing !== steps.length - measuredSteps || SCOPES.some(scope =>
        status.usageCoverage[scope] !== steps.filter(s => s.tokenScope === scope && (scope !== "legacy" || s.tokens !== null)).length)) return { code: "mismatch" };
  const cost = status.cost;
  if (cost !== undefined && (!object(cost) || cost.currency !== "USD" || cost.rate !== "blended" ||
      !integer(cost.priced) || cost.withFigures !== measuredSteps || cost.priced > measuredSteps ||
      !nullable(usd)(cost.usd) || (!cost.priced && cost.usd !== null) ||
      steps.some(s => !nullable(usd)(byNumber.get(s.n).cost) || (s.tokens === null && byNumber.get(s.n).cost !== null)))) return { code: "malformed" };
  if (cost) {
    const figures = steps.filter(s => byNumber.get(s.n).cost !== null).length;
    if (cost.usd !== null ? cost.priced !== figures : cost.priced < figures) return { code: "mismatch" };
    for (const s of steps) s.routingUsd = byNumber.get(s.n).cost;
  }
  return { code: "ok",
    tokens: { total: measuredSteps ? status.tokens.total : null, measuredSteps, executedSteps: steps.length, coverage: status.usageCoverage },
    cost,
  };
}

function countRetries(rows) {
  if (!rows) return null;
  const counts = { neutralReruns: 0, failureRetries: 0, requestedFailureBumps: 0, executionRetryDispatches: 0, rollbacks: 0, skipped: 0 };
  for (const r of rows) {
    if (r.skipped) { counts.skipped++; continue; }
    counts.neutralReruns += Array.isArray(r.neutralRetries) ? r.neutralRetries.length : 0;
    const bump = typeof r.tierWhy === "string" && /(?:^|, )\+(\d+) for [1-9]\d* failed attempt\(s\)(?:,|$)/.exec(r.tierWhy);
    if (bump) {
      counts.failureRetries++;
      if (Number(bump[1]) > 0) counts.requestedFailureBumps++;
    }
    if (r.template === tenx.executors.retry.template || (Array.isArray(r.retry) && r.retry.length)) counts.executionRetryDispatches++;
    if (typeof r.rolledBack === "string") counts.rollbacks++;
  }
  return counts;
}

function routerOutcome(meta, rows) {
  const action = meta?.outcome?.action ?? null;
  if (action !== "halt") return { action, haltReason: null, ownerHalt: action === "done" ? false : null };
  const reason = typeof meta.outcome.reason === "string" ? meta.outcome.reason : "";
  const last = rows?.findLast(r => !r.skipped);
  const owner = Boolean(last?.signals?.needsHuman) || /\bneeds a human\b/i.test(reason.split("Last note:")[0]);
  let haltReason = "unclassified";
  if (/^Step budget \d+ spent\./.test(reason)) haltReason = "budget";
  else if (/^[\w-]+ failed \d+ times in a row\./.test(reason)) haltReason = "retry-limit";
  else if (/^Step \d+ \([\w-]+\) hit its limit of \d+ neutral reruns/.test(reason)) haltReason = "neutral-limit";
  else if (owner) haltReason = "owner";
  else if (/^(?:Plan review|Implementation review|The OpenSpec verify verdict)\b/.test(reason)) haltReason = "review";
  return { action, haltReason, ownerHalt: owner };
}

function sessionEvidence(file) {
  const source = readSource(file && path.dirname(file), file, 64 * 1024 * 1024);
  let code = source.code;
  const asks = new Map();
  const denied = new Set();
  let result = null;
  let events = 0;
  if (code === "ok") {
    const lines = source.text.trimEnd().split("\n");
    for (const [i, line] of lines.entries()) {
      let e;
      try { e = JSON.parse(line); } catch {
        code = i === lines.length - 1 && events > 0 && !source.text.endsWith("\n") ? "truncated" : "malformed";
        break;
      }
      if (!object(e) || typeof e.type !== "string") { code = "malformed"; break; }
      events++;
      if (e.type === "assistant" && Array.isArray(e.message?.content)) {
        for (const call of e.message.content) {
          if (call?.type === "tool_use" && call.name === "AskUserQuestion" && typeof call.id === "string" && call.id) {
            const questions = Array.isArray(call.input?.questions) ? call.input.questions : [];
            asks.set(call.id, questions.map(q => safeLabel(q?.header)));
          }
        }
      }
      let denial = e.type === "permission_denied" || (e.type === "system" && e.subtype === "permission_denied");
      if (e.type === "system" && e.subtype === "hook_response" && e.hook_event === "PreToolUse") {
        try { denial = JSON.parse(e.stdout).hookSpecificOutput?.permissionDecision === "deny"; }
        catch { /* other hook output carries no permission decision */ }
      }
      const denialId = e.tool_use_id ?? e.hook_id ?? e.uuid;
      if (denial && typeof denialId === "string" && denialId) denied.add(denialId);
      if (e.type === "result" && e.parent_tool_use_id == null) result = e;
    }
  }
  const visible = events > 0 && (code === "ok" || code === "truncated");
  const final = visible ? result : null;
  return {
    code, cost: as(final?.total_cost_usd, usd),
    session: { durationMs: as(final?.duration_ms, integer), turns: as(final?.num_turns, integer), models: sessionModels(final?.modelUsage) },
    interactions: { scope: "claude-stream", childVisibility: "partial",
      completeness: !visible ? "unavailable" : code === "ok" && final ? "outer-session" : "partial",
      asks: visible ? asks.size : null,
      permissionDenials: Array.isArray(final?.permission_denials) ? final.permission_denials.length : visible && !final ? denied.size : null },
    // Only tool names and question headers leave the runner; inputs and question text can hold private context.
    deniedTools: Array.isArray(final?.permission_denials)
      ? final.permission_denials.map(d => /^[A-Za-z0-9_.:-]{1,80}$/.test(d?.tool_name) ? d.tool_name : "other") : [],
    askHeaders: visible ? [...asks.values()].flat() : [],
  };
}

// Per-model usage of the whole session (outer host and its subagents), as the CLI's result event reports it.
function sessionModels(usage) {
  if (!object(usage)) return [];
  return Object.entries(usage).filter(([model, u]) => /^claude-[a-z0-9.-]{1,64}$/.test(model) && object(u)).slice(0, 16).map(([model, u]) => {
    const tokens = ["inputTokens", "outputTokens", "cacheReadInputTokens", "cacheCreationInputTokens"].reduce((a, k) => a + (integer(u[k]) ? u[k] : 0), 0);
    return { model, tokens: integer(tokens) ? tokens : 0, usd: as(u.costUSD, usd) };
  });
}

const safeLabel = v => typeof v === "string" && /^[\p{L}\p{N} _.\/-]{1,24}$/u.test(v) ? v : "other";

// Denied tool names and asked question headers of the outer session, for the job summary; not part of the record.
export function sessionNotes(streamFile) {
  const { deniedTools, askHeaders } = sessionEvidence(streamFile);
  return { deniedTools, askHeaders };
}

export function buildRecord(config) {
  recordPath(config);
  requireKpi(commit(config.sourceCommit));
  const sources = routerSources(config.failureStage === "unsettled" ? null : config.runRoot, config.chain);
  const meta = parseMeta(sources.meta, config);
  const log = parseLog(sources.log, config);
  if (log.code === "ok" && meta.code !== "ok") log.code = "mismatch";
  const rows = log.code === "ok" ? log.value : null;
  const steps = (rows ?? []).filter(r => !r.skipped).map(projectStep);
  const status = readStatus(config.status, config, rows, steps, meta.value);
  const stream = sessionEvidence(config.streamFile);
  const toolkitRevisionSha256 = config.chain === "10x" && commit(config.toolkitCommit)
    ? createHash("sha256").update("agent-smith/live-kpi/toolkit-v1\0" + config.toolkitCommit).digest("hex") : null;
  return validateRecord({
    schemaVersion: 2, chain: config.chain, providerMode: config.providerMode, host: "claude",
    hostModel: config.hostModel ?? null, hostEffort: config.hostEffort ?? null, requestedRigor: "lean",
    sourceCommit: config.sourceCommit, runId: config.runId, runAttempt: config.runAttempt,
    versions: Object.fromEntries(["claude", "codex", "openspec"].map(k => [k, as(config.versions?.[k], version)])),
    toolkitRevisionSha256, hostElapsedMs: config.hostElapsedMs ?? null, exitCode: config.exitCode ?? null,
    failureStage: config.failureStage ?? null, acceptance: config.acceptance ?? null,
    evidence: { meta: meta.code, log: log.code, status: status.code, stream: stream.code },
    router: routerOutcome(meta.value, rows), steps, tokens: status.tokens ?? null, retries: countRetries(rows),
    costs: { claudeSessionUsd: stream.cost, allProvidersActualUsd: config.providerMode === "claude" ? stream.cost : null,
      routingEstimateUsd: status.cost?.usd ?? null, pricedSteps: status.cost?.priced ?? null, stepsWithFigures: status.cost?.withFigures ?? null },
    session: stream.session, interactions: stream.interactions,
  }, config);
}
