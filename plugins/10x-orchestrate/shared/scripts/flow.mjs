import { pluginIdentity } from "./plugin-identity.mjs";
import { CHAIN_DIRS, SHARED_DIR, SKILL_DIR, DEFAULT_CHAIN, chainInfo, chainModule, installedChains } from "./chains.mjs";
import fs from "node:fs";
import path from "node:path";
import {
  ROOT, out, readJson, executed, writeLog, writeFileAtomic, isObject, rigorLevels, loadPrices, estimateCost,
  halt, providerOf, hostOf, claudeCaptureMode, claudeDispatchBinding, claudeAttemptInput, prCommentField,
} from "./state.mjs";
import { PROMPT_PLACEHOLDERS, narrowPlaceholders, render } from "./steps.mjs";
import { normalizeAccounting, unavailableEvidence, accountingFor, usageCoverage, usageFigure, TRANSCRIPT_LIMITATION } from "./usage.mjs";
export { cleanUsage } from "./usage.mjs";

// ---- report ---------------------------------------------------------------

// The archive lines of the report. The archive step itself leaves no log entry, so this is where a reader of the moved copy learns about it.
function archiveLines(id, meta, oneLine) {
  if (meta.archive !== true) return [];
  const o = meta.outcome;
  if (!o) return ["Archive: not run (run not ended)"];
  if (o.action !== "done") return ["Archive: not run (run halted)"];
  return chainModule(meta.chain).archiveLines(id, o, oneLine);
}

// The Cost (estimate) line under the totals line: a blended rate over the steps that have a token figure and a price.
function costLine(cost, hasTreeUsage) {
  const scope = hasTreeUsage ? " · routing-rate approximation: child usage can be priced at the enclosing dispatch rate" : "";
  const missing = cost.unpriced.length ? ` · no price for: ${cost.unpriced.join(", ")}` : "";
  if (cost.priced > 0 && !Number.isFinite(cost.usd)) return `Cost (estimate): - (aggregate unavailable)${scope}${missing}`;
  if (cost.priced === 0) return `Cost (estimate): - (no step with a token figure has a price) at a blended rate${missing}${scope}`;
  return `Cost (estimate): $${cost.usd.toFixed(2)} at a blended rate (USD per million tokens, no input/output split) · priced ${cost.priced} of ${cost.withFigures} steps with a token figure${missing}${scope}`;
}

const USAGE_SOURCE_NAMES = { "claude-native": "Claude", "claude-transcript": "Claude transcript", "codex-rollout": "Codex", unknown: "Host" };

// Use normalized evidence and fixed labels so this line stays short even on mixed runs.
function usageLimitations(log, host) {
  const counts = new Map();
  for (const entry of log) {
    const evidence = entry.usageEvidence;
    if (!isObject(entry.result) || evidence?.status !== "unavailable" || entry.usage?.totalTokens !== undefined) continue;
    const { reason, source } = evidence;
    const nativeClaude = source === "claude-native" && providerOf(entry) === "claude";
    let label;
    if (reason === "capture-disabled" && nativeClaude && host === "claude") {
      label = "Native Claude token capture was off";
    } else if (reason === "incomplete-capture" && nativeClaude && host === "codex" && entry.usage?.durationMs !== undefined) {
      label = "Headless Claude on Codex recorded duration only";
    } else if (reason === "missing-source") {
      label = `${USAGE_SOURCE_NAMES[source]} usage source unavailable`;
    } else if (reason === "unsupported-host") {
      label = `${USAGE_SOURCE_NAMES[source]} version unqualified for token accounting`;
    }
    if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  if (!counts.size) return null;
  const clauses = [...counts].map(([label, count]) => `${label} (${count} ${count === 1 ? "step" : "steps"})`);
  return `Token capture limitations: ${clauses.join(" · ")}`;
}

function buildReport(id, meta, fullLog) {
  const mod = chainModule(meta.chain);
  const oneLine = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
  const log = executed(fullLog).map((entry) => ({ ...entry, ...accountingFor(entry) }));
  const coverage = usageCoverage(log);
  const limitations = usageLimitations(log, hostOf(meta));
  const skips = fullLog.filter((e) => e.skipped);
  const o = meta.outcome;
  const outcome = o ? `${o.action}${o.reason ? ` - ${oneLine(o.reason)}` : ""}` : "not ended";
  const tokens = (e) => (typeof e.usage?.totalTokens === "number" ? e.usage.totalTokens : null);
  // The cost estimate, only when the merged policy prices a model; without prices the report is as before.
  const prices = loadPrices(meta.chain ?? DEFAULT_CHAIN);
  const cost = prices ? estimateCost(log, prices) : null;
  const rows = log.map((e) => {
    const shown = e.result ? (e.ok ? "ok" : e.fallback ? "fallback" : "failed") : "-";
    // The step commit of an isolated run, short.
    const committed = typeof e.commit === "string" ? `${shown} (${e.commit.slice(0, 7)})` : shown;
    // Neutral reruns after orchestrator faults, also on a pending entry ("-, 1 neutral rerun").
    const k = neutralCount(e);
    const result = k ? `${committed}, ${k} neutral rerun${k === 1 ? "" : "s"}` : committed;
    const t = tokens(e);
    const usd = cost ? cost.perEntry[e.n] : undefined;
    const costCell = cost ? ` ${typeof usd === "number" ? `$${usd.toFixed(4)}` : "-"} |` : "";
    const provider = providerOf(e);
    const model = provider === "openai" && typeof e.result?.resolvedModel === "string" ? `${e.model} (${e.result.resolvedModel})` : e.model;
    return `| ${e.n} | ${mod.reportStep(e)} | ${provider} | ${model} | ${e.effort} | ${e.tier} | ${e.simple ? "yes" : "no"} | ${result} | ${t === null ? "-" : t} |${costCell}`;
  });
  const withTokens = log.filter((e) => tokens(e) !== null);
  const total = usageFigure(log, "totalTokens").total;
  const subtotal = withTokens.length > 0 && withTokens.length < log.length ? " · subtotal" : "";
  return [
    `# Run report: ${id}`,
    "",
    ...(coverage.transcript ? [TRANSCRIPT_LIMITATION, ""] : []),
    ...(limitations ? [limitations, ""] : []),
    `Goal: ${oneLine(meta.goal) || "-"}`,
    ...(isObject(meta.rigor) && meta.rigor.level ? [`Rigor: ${meta.rigor.level}${meta.rigor.by ? ` (${oneLine(meta.rigor.by)})` : ""}`] : []),
    `Provider mode: ${meta.providerMode ?? "legacy (ladder-driven)"}`,
    `Outcome: ${outcome}`,
    ...archiveLines(id, meta, oneLine),
    ...sweptHeader(log),
    "",
    `| # | Step | Provider | Model | Effort | Tier | Simple | Result | Tokens |${cost ? " Cost (est.) |" : ""}`,
    `| --- | --- | --- | --- | --- | --- | --- | --- | --- |${cost ? " --- |" : ""}`,
    ...rows,
    "",
    `Steps: ${log.length} · Tokens: ${total === null ? "unavailable (overflow)" : withTokens.length ? total : "-"} (figures for ${withTokens.length} of ${log.length} steps)${subtotal}${skips.length ? ` · Skipped: ${skips.length}` : ""}`,
    ...(cost ? [costLine(cost, coverage.verified || coverage.transcript)] : []),
    "",
    "## Token coverage",
    "",
    `Verified observed host usage: ${coverage.verified} · Unavailable: ${coverage.unavailable} · Legacy/unverified scope: ${coverage.legacy} · Missing figures: ${coverage.missing} · Transcript: ${coverage.transcript}`,
    "Provider, model and tier groups describe the enclosing dispatch.",
    ...(coverage.legacy ? ["Legacy figures retain their original unverified scope."] : []),
    ...log.filter((entry) => entry.usageEvidence?.status === "unavailable").map((entry) => `- Step ${entry.n} ${entry.step}: ${entry.usageEvidence.reason} — ${entry.usageEvidence.explanation}`),
    "",
    ...(skips.length ? [
      "## Skipped steps",
      "",
      "| After step | Step | Reason | Rigor |",
      "| --- | --- | --- | --- |",
      ...skips.map((e) => `| ${e.afterN} | ${e.step} | ${oneLine(e.reason).replace(/\|/g, "/")} | ${e.rigor ?? "-"} |`),
      "",
    ] : []),
    ...sweptLines(log, oneLine),
    ...rollbackLines(log),
    ...neutralLines(log),
    ...mod.reportSections(log, fullLog, oneLine),
  ].join("\n");
}

// The paths outside the change folder that step commits of an isolated run took under the chore subject (`swept` of a
// log entry), per entry; entries without any are left out.
const sweptEntries = (log) => log.filter((e) => Array.isArray(e.swept) && e.swept.length > 0);

// The header line for sweptLines, so the pull request body (the report lines before the table) shows it. None, no line.
function sweptHeader(log) {
  const rows = sweptEntries(log);
  if (!rows.length) return [];
  const paths = rows.reduce((sum, e) => sum + e.swept.length, 0);
  return [`Code under chore commits: ${paths} path(s) in ${rows.length} step commit(s); see "Code committed by the router"`];
}

// The "Code committed by the router" section: per step commit, the paths outside the change folder it holds. None, no
// section.
function sweptLines(log, oneLine) {
  const rows = sweptEntries(log);
  if (!rows.length) return [];
  return [
    "## Code committed by the router",
    "",
    "These paths sat uncommitted when a step ended and went into the router's `chore` step commit, so release-please " +
      "lists no changelog line for them.",
    "",
    ...rows.flatMap((e) => [
      `- step ${e.n} ${e.step}${e.commit ? ` (${String(e.commit).slice(0, 7)})` : ""}:`,
      ...e.swept.map((path) => `  - \`${oneLine(path)}\``),
    ]),
    "",
  ];
}

// The "Rolled-back steps" section of an isolated run: one line per failed step whose partial edits sit under a side
// ref, reset away (rolledBack) or left in the worktree because the run halted (kept). None, no section.
function rollbackLines(log) {
  const rows = log.filter((e) => typeof e.rolledBack === "string" || typeof e.kept === "string").map((e) =>
    typeof e.kept === "string"
      ? `- step ${e.n} ${e.step}: \`${e.kept}\` kept (run halted)`
      : `- step ${e.n} ${e.step}: \`${e.rolledBack}\` rolled back to ${String(e.startSha).slice(0, 7)}`);
  if (!rows.length) return [];
  return [
    "## Rolled-back steps",
    "",
    "Partial edits of failed steps, kept under a side ref. Inspect one with `git show --stat <ref>`.",
    "",
    ...rows,
    "",
  ];
}

// The number of neutral reruns a log entry had after orchestrator faults (0 when none or malformed).
function neutralCount(e) {
  return Array.isArray(e.neutralRetries) ? e.neutralRetries.length : 0;
}

// The "Neutral reruns" section: one line per step the router returned again unchanged after the orchestrator declared a
// fault of its own (orchestrator-error), then the orchestrator's notes. The notes are orchestrator text and the report
// may be posted to a pull request as it is, so each is one line, without backticks, cut like a lesson candidate.
// None, no section.
function neutralLines(log) {
  const rows = log.filter((e) => neutralCount(e) > 0).flatMap((e) => {
    const k = neutralCount(e);
    const notes = e.neutralRetries
      .map((r) => (isObject(r) && typeof r.note === "string" ? cleanReportNote(r.note, NEUTRAL_NOTE_MAX) : ""))
      .filter(Boolean);
    return [`- step ${e.n} ${e.step}: ${k} rerun${k === 1 ? "" : "s"} after an orchestrator fault`, ...notes.map((note) => `  - ${note}`)];
  });
  if (!rows.length) return [];
  return [
    "## Neutral reruns",
    "",
    "Steps returned again unchanged (same prompt, model and effort) after the orchestrator declared a fault of its own; " +
      "no failed attempt was counted. The notes are the orchestrator's.",
    "",
    ...rows,
    "",
  ];
}

// Both chains report the measured verdict from the log, independent of later edits.
export function reviewFindings(log, describe = () => ({})) {
  const count = (n) => (Number.isInteger(n) && n >= 0 ? n : 0);
  const rows = log.filter((e) => isObject(e.review)).map((e) => {
    const r = e.review;
    const { confirm = "", open = "" } = describe(e, r);
    const verdict = typeof r.verdict === "string" && r.verdict !== "" ? r.verdict : "-";
    return `- step ${e.n} ${e.step}${confirm}: ${verdict}, ${count(r.critical)} critical, ${count(r.warnings)} warnings measured${open}`;
  });
  if (!rows.length) return [];
  return [
    "## Review findings",
    "",
    "Counts as recorded when each review step ended; later edits of a review file are not reflected.",
    "",
    ...rows,
    "",
  ];
}

// A short note for a report or lesson: no format characters, one line, no backticks, cut on a word boundary.
export function cleanReportNote(raw, maxChars) {
  let text = raw
    .replace(/\p{Cf}/gu, "")
    .replace(/[\p{Cc}\s]+/gu, " ")
    .replace(/`/g, "'")
    .trim();
  const chars = Array.from(text);
  if (chars.length > maxChars) {
    let kept = chars.slice(0, maxChars);
    if (chars[maxChars] !== " " && kept.includes(" ")) kept = kept.slice(0, kept.lastIndexOf(" "));
    text = kept.join("").trim();
  }
  return text;
}

// Returns the report path relative to the project root.
export function writeReport(p, id, meta, log) {
  fs.mkdirSync(p.dir, { recursive: true });
  writeFileAtomic(p.report, buildReport(id, meta, log));
  return path.relative(ROOT, p.report);
}

// Writes the end of a run: log, meta.json outcome and report.md. Prints nothing and does not exit.
// An ordinary halt of an archive run gets archive and committed here; a result that has its own archive field keeps it.
export function finishRun(p, id, meta, log, result) {
  writeLog(p.log, log);
  meta.outcome = { action: result.action, reason: result.reason };
  if (result.action === "done") {
    meta.outcome.manualPending = Array.isArray(result.manualPending) ? result.manualPending : [];
    Object.assign(meta.outcome, chainModule(p.chain).doneFields(result));
  }
  writeFileAtomic(p.meta, JSON.stringify(meta, null, 2) + "\n");
  let report = null;
  let reportError;
  try { report = writeReport(p, id, meta, log); } catch (e) { reportError = e.message; }
  const extra = meta.archive === true && result.action === "halt" && result.archive === undefined
    ? { archive: "skipped: run halted", committed: false } : {};
  const pr = prCommentField(meta);
  return reportError ? { ...result, ...extra, ...pr, report, reportError } : { ...result, ...extra, ...pr, report };
}

// Every end of run goes through here so no branch can skip the report.
export function endRun(p, id, meta, log, result) {
  return out(finishRun(p, id, meta, log, result));
}

// The fixed path is the only authority for task I/O; stored/action paths are compared, never followed.
export function promptFilePath(p) {
  const file = path.join(p.dir, "prompt.md");
  if (fs.realpathSync(p.dir) !== path.join(fs.realpathSync(ROOT), path.relative(ROOT, p.dir))) {
    throw new Error("Prompt directory must belong to the run root without symlink redirects");
  }
  try {
    if (!fs.lstatSync(file).isFile()) throw new Error("Prompt must be a regular file without redirects");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  return file;
}

export function prepareHandoff(p, entry) {
  const file = promptFilePath(p);
  if (fs.existsSync(file)) throw new Error("Unowned prompt.md collision; preserve or move it before retrying");
  const contract = entry.pendingPrompt.trimEnd().split("\n").at(-1);
  if (!contract.startsWith("RESULT: ")) throw new Error("Task has no final RESULT contract");
  entry.pendingHandoff = {
    promptFile: path.relative(ROOT, file),
    prompt: `Read and follow the entire task file exactly: ${JSON.stringify(file)}. Never stage it. If unreadable, report "failed" and why. End with one line (signals optional):\n${contract}`,
  };
}

export function publishHandoff(p, entry) {
  if (!entry.pendingHandoff) return { prompt: entry.pendingPrompt };
  const file = promptFilePath(p);
  if (entry.pendingHandoff.promptFile !== path.relative(ROOT, file)) throw new Error("Stored prompt path differs from the fixed task path");
  writeFileAtomic(file, entry.pendingPrompt);
  return entry.pendingHandoff;
}

// The marker survives result persistence and every cleanup failure, including a failed final log write.
export function cleanupHandoff(p, log) {
  const last = executed(log).at(-1);
  if (!last?.result || !last.pendingHandoff) return;
  removeHandoffFile(p, last);
  delete last.pendingHandoff;
  writeLog(p.log, log);
}

function removeHandoffFile(p, entry) {
  if (!entry.pendingHandoff) return;
  const file = promptFilePath(p);
  if (entry.pendingHandoff.promptFile !== path.relative(ROOT, file)) throw new Error("Stored prompt path differs from the fixed task path");
  try { fs.unlinkSync(file); } catch (error) { if (error.code !== "ENOENT") throw error; }
}

// ---- neutral rerun after an orchestrator fault ------------------------------

// The result status an orchestrator writes when the fault is its own and no subagent of the step ran or still runs.
export const ORCHESTRATOR_ERROR = "orchestrator-error";
// The longest note kept per neutral rerun, in code points.
const NEUTRAL_NOTE_MAX = 200;

// limits.maxNeutralRetries, validated at load (policyProblems): a non-negative integer.
// 0 turns neutral reruns off, so the status then reads as any unknown status (a failed attempt).
export function maxNeutralRetries(policy) {
  return policy.limits.maxNeutralRetries;
}

// Runs before attachResult. When the last executed entry has no result and last-result.json holds the status
// orchestrator-error, the same entry is returned again: same n, tier, prompt, startedAt, startSha and before, so no
// failed attempt, tier bump, rigor rise, rollback or budget use follows. At the cap the run halts. Prints and exits in
// those cases; returns (and changes nothing) in every other case, so the caller goes on as before.
export function neutralPending(p, log, policy) {
  const last = executed(log).at(-1);
  return last && !last.result && maxNeutralRetries(policy) > 0 && readJson(p.result, null)?.status === ORCHESTRATOR_ERROR;
}

export function neutralRetry(p, id, meta, log, policy, visibility = {}, adapter) {
  if (!neutralPending(p, log, policy)) return;
  const ran = executed(log);
  const last = ran.at(-1);
  const result = readJson(p.result, null);
  const cap = maxNeutralRetries(policy);
  const resultFile = path.relative(ROOT, p.result);
  // An entry logged before this feature has no stored prompt; the file stays so the orchestrator can replace it.
  if (typeof last.pendingPrompt !== "string") {
    halt(`Step ${last.n} (${last.step}) was logged without a stored prompt, so it cannot be rerun unchanged after an orchestrator fault. ` +
      `Write ${resultFile} with {"status":"failed","note":"..."} to count the attempt, then run next.`);
  }
  const reruns = Array.isArray(last.neutralRetries) ? last.neutralRetries : [];
  if (reruns.length >= cap) {
    removeHandoffFile(p, last);
    fs.rmSync(p.result);
    return endRun(p, id, meta, log, {
      action: "halt",
      reason: `Step ${last.n} (${last.step}) hit its limit of ${cap} neutral reruns after orchestrator faults (limits.maxNeutralRetries). Needs a human. ` +
        "Fix the harness, then either write a result file with the real status (the router verifies the step by its files), " +
        `or raise limits.maxNeutralRetries in ${chainInfo(meta.chain).policyFile} and write the orchestrator-error result file again, then run next.`,
      steps: ran.length,
    });
  }
  if (meta.providerMode && visibility.providersByStep) {
    const templates = policy.splitProviders[meta.chain ?? DEFAULT_CHAIN].hostTemplates;
    const role = templates[last.template] === last.step ? last.template : last.step;
    visibility.providersByStep[role] = providerOf(last);
  }
  const handoff = publishHandoff(p, last);
  const note = typeof result.note === "string" ? Array.from(result.note.replace(/\s+/g, " ").trim()).slice(0, NEUTRAL_NOTE_MAX).join("") : "";
  fs.rmSync(p.result);
  last.neutralRetries = [...reruns, { at: Date.now(), note }];
  if (hostOf(meta) === "claude" && providerOf(last) === "claude") {
    last.pendingCapture = claudeDispatchBinding(claudeCaptureMode(policy, last), adapter);
  }
  writeLog(p.log, log);
  // A continued run must not keep the outcome of an earlier end (as next() does before a new step).
  if (meta.outcome) {
    delete meta.outcome;
    writeFileAtomic(p.meta, JSON.stringify(meta, null, 2) + "\n");
  }
  out({
    action: "run",
    change: id, root: ROOT, chain: p.chain ?? DEFAULT_CHAIN,
    ...visibility,
    n: last.n,
    step: last.step,
    ...(typeof last.agent === "string" ? { agent: last.agent } : {}),
    host: hostOf(meta),
    provider: providerOf(last),
    ...(hostOf(meta) === "claude" && providerOf(last) === "claude" ? { claudeCaptureMode: claudeCaptureMode(policy, last) } : {}),
    ...(providerOf(last) === "openai" ? { profile: last.profile } : {}),
    ...(providerOf(last) === "openai" && last.permissions != null ? { permissions: last.permissions } : {}),
    model: last.model,
    effort: last.effort,
    reason: `${last.reason}; tier ${last.tier} (${last.tierWhy})`,
    ...handoff,
    resultFile,
    neutralRetry: { count: last.neutralRetries.length, cap },
  });
}

// ---- result intake + verification ---------------------------------------

// Only validated signal keys reach the log.
const NEEDS_HUMAN_MAX = 300;
function cleanSignals(raw, policy, step, mod) {
  if (!isObject(raw)) return null;
  const clean = {};
  if (step !== mod.advisoryStep && typeof raw.rigor === "string" && rigorLevels(policy).includes(raw.rigor)) clean.rigor = raw.rigor;
  if (raw.needsHuman === true) clean.needsHuman = "The subagent asked for a human (no reason given).";
  else if (typeof raw.needsHuman === "string") {
    const text = raw.needsHuman.replace(/\s+/g, " ").trim().slice(0, NEEDS_HUMAN_MAX);
    if (text) clean.needsHuman = text;
  }
  Object.assign(clean, mod.stepSignals(raw, policy, step));
  return Object.keys(clean).length ? clean : null;
}

function removeResult(p) {
  try { fs.unlinkSync(p.result); } catch (error) { if (error.code !== "ENOENT") throw error; }
}

export function attachResult(p, log, policy, { id, chain, meta, agentId, adapter } = {}) {
  const ran = executed(log);
  const last = ran[ran.length - 1];
  if (!last) return;
  if (last.result) {
    removeResult(p);
    return;
  }
  if (!fs.existsSync(p.result)) {
    out({
      action: "halt",
      reason: `Step ${last.n} (${last.step}) has no result. Write ${path.relative(ROOT, p.result)} first. ` +
        `When the fault is the orchestrator's own and no subagent of the step is running, write {"status":"${ORCHESTRATOR_ERROR}","note":"..."} to rerun the step unchanged.`,
    }, 1);
  }
  let result = readJson(p.result, null);
  if (!result || typeof result !== "object") result = { status: "unknown", note: "unparseable result file" };
  // The stored prompt is only kept while the step is pending (a neutral rerun returns it unchanged).
  delete last.pendingPrompt;

  const mod = chainModule(chain ?? p.chain);
  const { verified, failedReview } = mod.verifyStep(last, p, ran, result, policy);
  // The raw signals object never reaches run.jsonl; only the cleaned one does.
  const { signals: rawSignals, usage: rawUsage, usageEvidence: rawEvidence, ...stored } = result;
  let accounting;
  if (meta && hostOf(meta) === "claude" && providerOf(last) === "claude") {
    const mode = claudeCaptureMode(policy, last);
    const source = mode === "transcript" ? "claude-transcript" : "claude-native";
    if (Object.hasOwn(last, "pendingCapture")) {
      for (const key of ["agentId", "sessionId", "runId", "invocation", "host", "router", "mode", "source", "sources",
        "process", "checkpoint", "hostVersion", "claudeCaptureMode", "pendingCapture", "totalTokens", "durationMs", "toolUses"]) delete stored[key];
      const descriptor = claudeAttemptInput(mode, { change: id, chain, n: last.n, step: last.step },
        last.pendingCapture, last.neutralRetries?.at(-1)?.at ?? last.startedAt);
      accounting = adapter?.collectClaudeUsage(descriptor, process.env, agentId)
        ?? { usageEvidence: unavailableEvidence("missing-source", { source }) };
      delete last.pendingCapture;
    } else {
      // A pre-upgrade pending step still carries its orchestrator's on-time evidence or legacy numeric figure.
      accounting = normalizeAccounting(rawUsage, rawEvidence);
      if (!accounting.usageEvidence && accounting.usage?.totalTokens === undefined) {
        accounting.usageEvidence = unavailableEvidence("missing-identity", { source });
      }
    }
  } else accounting = normalizeAccounting(rawUsage, rawEvidence);
  last.result = { ...stored, ...accounting };
  Object.assign(last, accounting);
  const signals = cleanSignals(rawSignals, policy, last.step, mod);
  if (signals) last.signals = signals;
  last.verified = verified;
  last.ok = result.status === "done" && verified;
  last.finishedAt = Date.now();
  // Persist before deleting: a router error later in `next` must not lose the result.
  writeLog(p.log, log);
  removeResult(p);
  return failedReview;
}

// ---- prompt text ------------------------------------------------------------

// @prompts/<file>.md (under this skill) or @<skill>/prompts/<file>.md (under another skill folder of this plugin).
// The skill name has no dot or slash, so no reference leaves the plugin's skills/ folder.
const PROMPT_REF = /^@(?:([a-z0-9][a-z0-9-]*)\/)?prompts\/([A-Za-z0-9._-]+\.md)$/;
const isPromptRef = (part) => part.startsWith("@prompts/") || /^@[a-z0-9][a-z0-9-]*\/prompts\//.test(part);

// A prompt value is a string or an array of strings, joined with newlines. A part that is @prompts/<name>.md is
// resolved under the default skill and then shared/. @<skill>/prompts/<name>.md names a file
// under skills/<skill>/prompts/. References resolve before render(), so a goal text never injects one. Throws an Error
// naming the template when the key is missing or a reference does not resolve; main turns it into a JSON halt.
export function promptText(policy, template) {
  const value = policy.prompts?.[template];
  const parts = typeof value === "string" ? [value] : Array.isArray(value) ? value : null;
  if (!parts) throw new Error(`policy.prompts.${template} is missing or is not a string or an array of strings`);
  return parts.map((part) => {
    if (typeof part !== "string") throw new Error(`policy.prompts.${template} has a part that is not a string`);
    if (!isPromptRef(part)) return part;
    const ref = PROMPT_REF.exec(part);
    if (!ref) throw new Error(`policy.prompts.${template} has a bad reference ${part}`);
    const dir = ref[1] ? path.resolve(SKILL_DIR, "..", ref[1]) : SKILL_DIR;
    for (const root of dir === SKILL_DIR ? [dir, SHARED_DIR] : [dir]) {
      try {
        return fs.readFileSync(path.join(root, "prompts", ref[2]), "utf8").trim();
      } catch (error) {
        if (error.code !== "ENOENT") break;
      }
    }
    throw new Error(`policy.prompts.${template} refers to ${part}, which cannot be read`);
  }).join("\n");
}

// Every prompt of the policy must resolve before next() consumes last-result.json. A bad @prompts/ reference then ends
// the call with a clear halt and leaves the result file and the log untouched, so the run is recoverable after the
// policy is fixed. The rule files must read too (checkRules), so a broken install halts here and not mid-assembly.
export function checkPrompts(policy, dirs = RULE_DIRS) {
  const prompts = isObject(policy.prompts) ? policy.prompts : {};
  for (const template of Object.keys(prompts).filter((key) => key !== "byFile")) {
    try {
      promptText(policy, template);
    } catch (e) {
      throw new Error(`${e instanceof Error ? e.message : String(e)}. The result file and the log are untouched: fix the policy and run next again.`);
    }
  }
  try {
    checkRules(policy, dirs);
  } catch (e) {
    throw new Error(`${e instanceof Error ? e.message : String(e)}. The result file and the log are untouched: restore the plugin file and run next again.`);
  }
}

// ---- rule levels (ADR-023) ------------------------------------------------------

// Always-true files use fixed paths outside policy. Tests can supply a scratch layout.
export const RULE_DIRS = { shared: SHARED_DIR, ...CHAIN_DIRS };
const RULE_STEP = /^[a-z0-9][a-z0-9-]*$/;

// The trimmed text of a rule file. A missing optional file reads as "". A missing top.md, or any file that exists but
// cannot be read (a permission error, a folder in its place), throws an Error naming its path from the plugin root.
function ruleFile(dirs, file, required = false) {
  try {
    return fs.readFileSync(file, "utf8").trim();
  } catch (e) {
    if (!required && e?.code === "ENOENT") return "";
    throw new Error(`${path.relative(path.dirname(dirs.shared), file).split(path.sep).join("/")} cannot be read`);
  }
}

const stepRuleFile = (dirs, chain, step) => (typeof step === "string" && RULE_STEP.test(step) ? path.join(dirs[chain], "rules/steps", `${step}.md`) : null);

// Reads every rule file the router may append, for every step of policy.steps and both chains. Throws like ruleFile.
export function checkRules(policy, dirs = RULE_DIRS) {
  ruleFile(dirs, path.join(dirs.shared, "rules/top.md"), true);
  for (const chain of Object.keys(dirs)) {
    if (chain === "shared" || !fs.lstatSync(dirs[chain], { throwIfNoEntry: false })) continue;
    ruleFile(dirs, path.join(dirs[chain], "rules/chain.md"));
    for (const step of Object.keys(isObject(policy.steps) ? policy.steps : {})) {
      const file = stepRuleFile(dirs, chain, step);
      if (file) ruleFile(dirs, file);
    }
  }
}

// Everything after the step template and the advisor rules, "\n\n"-joined with empty parts skipped: the chain defaults
// (prompts.chain-<chain>, rendered), the generic defaults (prompts.suffix, unrendered), then the always-true block: the
// step file and the chain file (rendered, each optional) and top.md last (unrendered, required), so the RESULT format
// ends every prompt. Earlier defaults are more specific, and top.md states the precedence.
export function ruleTail(policy, { chain = DEFAULT_CHAIN, step, vars = {}, dirs = RULE_DIRS } = {}) {
  const key = `chain-${chain}`;
  const stepFile = stepRuleFile(dirs, chain, step);
  return [
    policy.prompts?.[key] === undefined ? "" : render(promptText(policy, key), vars),
    promptText(policy, "suffix"),
    stepFile ? render(ruleFile(dirs, stepFile), vars) : "",
    render(ruleFile(dirs, path.join(dirs[chain], "rules/chain.md")), vars),
    ruleFile(dirs, path.join(dirs.shared, "rules/top.md"), true),
  ].map((part) => part.trim()).filter(Boolean).join("\n\n");
}

// The first {name} in a prompt template that the router never fills for it (PROMPT_PLACEHOLDERS, or its own shorter
// list in narrowPlaceholders()), as a halt text, else null. A template that does not resolve is skipped: checkPrompts
// reports it with its own text. Never throws.
export function promptProblem(policy, chain) {
  const narrow = narrowPlaceholders();
  const prompts = isObject(policy?.prompts) ? policy.prompts : {};
  for (const template of Object.keys(prompts).filter((key) => key !== "byFile")) {
    let text;
    try {
      text = promptText(policy, template);
    } catch {
      continue;
    }
    const known = Object.hasOwn(narrow, template) ? narrow[template] : PROMPT_PLACEHOLDERS;
    for (const [, name] of text.matchAll(/\{(\w+)\}/g)) {
      if (!known.includes(name)) {
        return `policy.prompts.${template} uses {${name}}, which the router never fills. Known placeholders: ${known.join(", ") || "none"}. ` +
          `Fix it in ${chainInfo(chain).policyFile}. Nothing was written.`;
      }
    }
  }
  return null;
}

const LESSON_DEFAULTS = { maxCandidates: 3, maxChars: 200 };

// The two lesson limits; a value that is not a positive safe integer reads as the default.
export function lessonLimits(policy) {
  const cfg = isObject(policy?.lessons) ? policy.lessons : {};
  const pick = (key) => (Number.isSafeInteger(cfg[key]) && cfg[key] > 0 ? cfg[key] : LESSON_DEFAULTS[key]);
  return { maxCandidates: pick("maxCandidates"), maxChars: pick("maxChars") };
}

// The upstream artifacts of preplan.artifacts that exist in the change folder, as a prompt line, else "".
// Paths are project-relative, in the order of first appearance in the map.
export function artifactsLine(p, policy) {
  const map = policy.preplan?.artifacts;
  if (!isObject(map)) return "";
  const found = [];
  for (const file of Object.values(map)) {
    if (typeof file !== "string" || !/^[A-Za-z0-9._-]+$/.test(file) || found.includes(file)) continue;
    if (fs.existsSync(path.join(p.change, file))) found.push(file);
  }
  if (!found.length) return "";
  const rel = found.map((file) => path.relative(ROOT, path.join(p.change, file)).split(path.sep).join("/"));
  return `\nUpstream artifacts (read each fully before planning): ${rel.join(", ")}`;
}

// ---- restricted step agents -------------------------------------------------------

// The opt-in restricted agent type for a step: the value of agents.steps.<step> when agents.restricted is
// the boolean true and that value is a non-blank string, else null. A malformed block reads as off and never throws.
// Keep this lookup separate from the Claude default so OpenAI capability rejection sees only explicit restrictions.
export function stepAgent(policy, step) {
  const c = policy.agents;
  if (!isObject(c) || c.restricted !== true || !isObject(c.steps) || !Object.hasOwn(c.steps, step)) return null;
  const name = c.steps[step];
  return typeof name === "string" && name.trim() ? name : null;
}

// Archive dispatch historically ignores restricted mappings. Both Claude assembly sites share the guarded default.
export function dispatchAgent(policy, target, step, archive = false) {
  if (providerOf(target) !== "claude") return null;
  const restricted = archive ? null : stepAgent(policy, step);
  return restricted ?? pluginIdentity().stepAgent;
}

// ---- opt-in advisor ---------------------------------------------------------------

// Does this template get the advisor rules (prompts.advisor)? Only when advisor.enabled is the boolean true and
// advisor.templates is an array of strings that names the template. A malformed block or list reads as off and never
// throws. The flag only adds prompt text: the router reads no settings file, never checks that a consult happened and
// never caps it.
export function advisorOn(policy, template) {
  const c = policy.advisor;
  if (!isObject(c) || c.enabled !== true) return false;
  const list = c.templates;
  if (!Array.isArray(list) || !list.every((t) => typeof t === "string")) return false;
  if (list.includes(template)) return true;
  for (const mod of installedChains()) {
    if (list.includes(mod.advisorAliases[template])) return true;
  }
  return false;
}

// Native Claude capabilities cannot be honored by an OpenAI child; never silently drop the opt-in.
export function dispatchProblem(policy, target, step, template) {
  if (providerOf(target) !== "openai") return null;
  if (stepAgent(policy, step)) return `OpenAI step ${step} cannot use the configured restricted agent. Disable agents.restricted or route this step to Claude.`;
  if (advisorOn(policy, template)) {
    return `OpenAI step ${step} cannot use the native Claude advisor. Disable advisor.enabled or route this step to Claude.`;
  }
  return null;
}
