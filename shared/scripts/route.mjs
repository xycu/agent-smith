#!/usr/bin/env node
// Router for /agent-smith:10x-pipeline.
// Decides the next step, model and effort from disk artifacts (plan.md Progress,
// review verdicts) plus the run log. The orchestrator never picks a model itself.
//
// Usage (run from the project root):
//   node route.mjs init   <change-id> [--goal "<text>"] [--rigor lean|standard|thorough] [--archive] [--chrome [false]] [--pr-comment [false]]   # Chrome is on unless --chrome false
//   node route.mjs next   <change-id> [--agent-id <id>]   # consumes the pending result
//   node route.mjs risk   <change-id>        # read-only: churn hot paths, plan hits, diff hits
//   node route.mjs status <change-id> [--report]   # --report (re)writes agent-smith/report.md
//   node route.mjs verify-archive <change-id> [--path <p>]   # read-only: is the change archived (files only, no git)
//   node route.mjs compare <change-id> --baseline <dir> [--routed <dir>] [--format md] [--unpinned]   # read-only: usage of a routed run against a baseline run
//                                      # --unpinned: the baseline is a routed run too (scorer off), for the scorer A/B
//   node route.mjs usage  <change-id> <n> (--usage-file <path> | --tokens N [--tool-uses N] [--duration-ms N])   # late usage
//   Every command takes --chain 10x|openspec. Without it, a run whose openspec/changes/<id>/agent-smith/meta.json
//   (or that of its archive folder) holds chain "openspec" is an OpenSpec run; any other run is 10x.
//
// Policy: <skill>/policy.json and skills/openspec-pipeline/policy.json, deep-merged with
// context/foundation/agent-smith-policy.json if present. Always-true rules: <skill>/rules/ (ADR-023).
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { normalizeAccounting, cleanInvocation, claudePathId, claudeCaptureSupported, readBoundedFile, accountingFor, usageCoverage, usageFigure, addFigures, TRANSCRIPT_LIMITATION } from "./usage.mjs";
import {
  ROOT, ID_RE, out, parseFlags, loadPolicy, policyProblems, readPlan, archiveDirs, archiveRoot, isArchiveName, frontmatterField, guardArchived, paths, readLog, executed,
  inspectMeta, readMeta, writeLog, writeFileAtomic, cleanupStateTemps, isFailure, budgetSteps, isObject, rigorLevels, maxLevel, resolveRigor, SHA_RE, runGit, gitOut,
  ignoredProbePaths, measureRisk, riskMeasured, scoreConfig, halt, acquireRunLock, priceTable, loadPrices, estimateCost, roundUsd,
  providerOf, hostOf, selectionProblem, providersByStep, stepPolicy, dispatchTarget, claudeDispatchBinding,
  prCommentField,
} from "./state.mjs";
import { scoreSummary } from "../../skills/10x-pipeline/scripts/preplan.mjs";
import { beforeExtra, doneNotes, manualRows, tierFor, render } from "./steps.mjs";
import { readOpenspec, decideOpenspec, missingChangeReason } from "../../skills/openspec-pipeline/scripts/openspec.mjs";
import {
  writeReport, finishRun, endRun, lessonLimits, attachResult, decide, promptText, checkPrompts, promptProblem, artifactsLine, dispatchAgent,
  advisorOn, neutralRetry, neutralPending, cleanUsage, dispatchProblem, ruleTail, checkRules, prepareHandoff, publishHandoff, cleanupHandoff,
  replanRecoveryProblem,
} from "./flow.mjs";
import {
  provenanceConfig, provenanceRecord, recordDrift, provenanceWarnings, authorityLine, gitMessage, notWorkTree,
  isolationOn, isolationCheck, worktreeLine, startCommit, stepCommit, fileTimes, resumeTimes, rollback, undoRollback, legacyReviewProblem,
  archiveDone, lateUsagePrecheck, lateUsageCommit,
} from "./isolation.mjs";
import { initPermissionWarnings } from "./init-permissions.mjs";
import { initUsageWarning, claudeUsagePreflight } from "./init-usage.mjs";

// Only the call that made a rollback can undo it on halt. Recovery in a new process restores timestamps only.
let undoOnError = null;

// A 10x run needs change.md (same text as decide in flow.mjs); halt before any write of init, next and status --report.
function haltNoChangeMd(p, id) {
  if (!fs.existsSync(path.join(p.change, "change.md"))) halt(`No change folder. Run /10x-new ${id} first.`);
}

// A rule file that cannot be read (a missing rules/top.md, a folder in place of a file) as a halt text, else null, so
// init, next and usage halt on a broken install before anything is written (ADR-023).
function ruleProblem(policy) {
  try {
    checkRules(policy);
    return null;
  } catch (e) {
    return `${e instanceof Error ? e.message : String(e)}. Restore the plugin file. Nothing was written.`;
  }
}

// A logged run's host and mode cannot be recovered without its metadata.
function missingMetadataProblem(p, meta) {
  return meta === null && fs.existsSync(p.log)
    ? `Cannot read an object from ${p.meta} for the existing run. Recover its metadata before continuing. Nothing was written.`
    : null;
}

function mutationMeta(p) {
  const meta = readMeta(p.meta, null);
  const problem = missingMetadataProblem(p, meta);
  if (problem) halt(problem);
  return meta;
}

async function next(id, policy, chain, validatedLog = null, agentId) {
  const p = paths(id, policy, chain);
  const openspec = chain === "openspec";
  guardArchived(p, id);
  // The router never creates an OpenSpec change (D3), so a missing folder halts before agent-smith/ is made.
  if (openspec && !fs.existsSync(p.change)) halt(`${missingChangeReason(id)} Nothing was written.`);
  if (!openspec) haltNoChangeMd(p, id);
  const meta = mutationMeta(p) ?? { id, goal: "" };
  const adapter = hostOf(meta) === "claude" ? await import("./claude-usage.mjs").catch(() => null) : null;
  if (isolationOn(policy) && meta.isolated !== true) {
    halt("isolation.require is on and meta.json does not record an isolated run. Run init first, in the run worktree. Nothing was written.");
  }
  const log = validatedLog ?? readLog(p.log).entries;
  const visibility = { providerMode: meta.providerMode ?? "legacy", providersByStep: providersByStep(policy, meta) };
  const bad = selectionProblem(policy, meta, !neutralPending(p, log, policy));
  if (bad) halt(bad);
  checkPrompts(policy);
  cleanupStateTemps(p.dir);
  fs.mkdirSync(p.dir, { recursive: true });
  resumeTimes(p, id, meta, log, policy);
  // An orchestrator-error result reruns the pending entry unchanged (or halts at limits.maxNeutralRetries) and exits;
  // any other case returns here and goes on as before.
  neutralRetry(p, id, meta, log, policy, visibility, adapter);
  const ranNow = executed(log);
  const lastRan = ranNow.at(-1);
  const previousOutcome = lastRan?.result ? meta.outcome : null;
  const justFailedReview = attachResult(p, log, policy, { id, chain, meta, agentId, adapter });
  cleanupHandoff(p, log);
  const failedReplan = !openspec && lastRan?.template === "plan-replan" && isFailure(lastRan);
  const replanPlan = failedReplan ? readPlan(p.plan, { fingerprint: true }) : null;
  const replanProblem = failedReplan ? replanRecoveryProblem(lastRan, replanPlan, previousOutcome) : null;
  // A first halt restores the failed step's partial edits. Compare future repairs with those bytes, before rollback.
  if (replanProblem && !lastRan.replanAck && !Object.hasOwn(lastRan, "planBaseline")) {
    lastRan.planBaseline = replanPlan.fingerprint;
  }
  // An isolated run commits what a successful step left before risk, rigor and decide read the files.
  stepCommit(p, id, meta, log, policy);
  // An isolated run rolls a failed step back before risk, rigor and decide read the files. When this call ends in a
  // halt instead of a next step, the rollback is undone first, so the partial edits stay for a human.
  const rb = failedReplan && !replanProblem ? null : rollback(p, id, meta, log, policy);
  const undoFailure = () => {
    const failure = undoRollback(p, meta, log, rb);
    if (!failure || rb.last.kept) return failure;
    return `The rollback was not undone: ${failure} The partial edits are kept under ${rb.ref}.`;
  };
  // A router error later in this call runs the same undo. Finalize any incomplete timestamp restoration.
  if (rb) undoOnError = (reason) => {
    const failure = undoFailure();
    const updated = `${reason} ${failure ?? "The rollback of the failed step was undone; its partial edits are back in the worktree."}`;
    if (isObject(rb.last.timestamps)) {
      out(finishRun(p, id, meta, log, { action: "halt", reason: updated, steps: executed(log).length }), 1);
    }
    return updated;
  };
  const end = (result) => {
    undoOnError = null;
    if (rb && result.action === "halt") {
      const failure = undoFailure();
      if (failure) result = { ...result, reason: `${result.reason} ${failure}` };
    }
    return endRun(p, id, meta, log, { ...visibility, ...result });
  };

  const planNow = (!rb && replanPlan) || readPlan(p.plan);
  const risk = planNow.exists ? measureRisk(p, meta, log, policy) : null;
  const { level, changed } = resolveRigor(meta, log, policy, planNow, risk);
  // A policy, prompt or agent edit since the record adds its section to provenance.drift; meta.json is written only then.
  const drifted = recordDrift(meta, policy);
  if (changed || drifted) writeFileAtomic(p.meta, JSON.stringify(meta, null, 2) + "\n");

  // A subagent that cannot decide from evidence stops the run once. The ack lives on the log entry.
  let humanReason = "";
  if (lastRan?.signals?.needsHuman && !lastRan.needsHumanAck) {
    lastRan.needsHumanAck = true;
    humanReason = `Step ${lastRan.n} (${lastRan.step}) needs a human: ${lastRan.signals.needsHuman}`;
  }
  if (failedReplan) {
    // An acknowledgement without a baseline records a qualifying legacy edit. Later halts can replace meta.outcome.
    lastRan.replanAck = true;
    if (replanProblem) {
      const checked = lastRan.before?.done;
      const keep = Array.isArray(checked) && checked.length ? ` (${checked.join(", ")})` : "";
      const commit = meta.isolated === true ? " Commit the repair before resuming so a later rollback preserves it." : "";
      const reason = `${replanProblem} Needs a human.${humanReason ? ` ${humanReason}.` : ""} ` +
        `Edit plan.md in the run worktree, keep the previously checked Automated rows${keep}, and leave at least one pending Automated row under ## Progress.` +
        `${commit} Rerun the pipeline or resume with init or next.`;
      return end({ action: "halt", reason, steps: ranNow.length });
    }
  }
  if (humanReason) return end({ action: "halt", reason: humanReason, steps: ranNow.length });

  const budget = Math.max(1, policy.limits.maxTotalSteps + (policy.rigor.budgetDelta?.[level] ?? 0));

  // decide() may skip a step: log the skip and ask again. A step is skipped at most once per call, because a
  // logged skip marks it handled; a second skip of the same step is a router bug and halts. Different steps may
  // skip in turn (the three pre-plan gates can all close), and step names are finite, so the loop ends.
  const skippedNow = new Set();
  const loggedBefore = log.length;
  let d;
  const legacyReviewCheck = meta.isolated === true ? (file, attempt) => legacyReviewProblem(file, attempt, policy) : null;
  for (;;) {
    // The OpenSpec chain has its own order (ADR-013 D4) and no score, pre-plan, executor or manual-verify step.
    d = openspec ? decideOpenspec(p, log, policy, meta) : decide(p, log, policy, meta, { level, risk, justFailedReview, legacyReviewCheck });
    if (!d.skip) break;
    if (skippedNow.has(d.skip.step)) {
      return end({ action: "halt", reason: "Router error: skip loop", steps: executed(log).length });
    }
    skippedNow.add(d.skip.step);
    log.push({
      skipped: true,
      step: d.skip.step,
      reason: d.skip.reason,
      rigor: level,
      risk: d.skip.risk,
      score: d.skip.score,
      afterN: executed(log).length,
      at: Date.now(),
    });
    writeLog(p.log, log);
  }
  const ran = executed(log);
  if (d.done && meta.archive === true) return archiveDone(p, id, meta, log, policy, level, d, visibility, adapter);
  if (d.halt || d.done) {
    return end(d.done
      ? {
        action: "done", reason: d.reason, manualPending: d.manualPending, ...doneNotes(d), steps: ran.length,
        ...(openspec ? {} : { changeStatus: frontmatterField(path.join(p.change, "change.md"), "status") }),
      }
      : { action: "halt", reason: d.halt, steps: ran.length });
  }

  const reviewDiagnostic = d.reviewFailure ? " " + d.reviewFailure : "";

  // The budget halts only a run that still has a step to run; done and decide's own halts win (issue #87).
  if (budgetSteps(log) >= budget) {
    // This halt decides nothing: the skips logged above are dropped, so the resumed run decides them again from the
    // files it then finds (a logged skip would stay handled, whatever the owner changes before the resume).
    if (log.length > loggedBefore) {
      log.length = loggedBefore;
      writeLog(p.log, log);
    }
    return end({ action: "halt", reason: `Step budget ${budget} spent.${reviewDiagnostic}` });
  }

  // An OpenSpec run has no plan (p.plan is null), so tierFor gets the empty summary: no phase bump, no simple discount.
  const plan = readPlan(p.plan);
  // The score shift reads the summary from the log, never complexity.json.
  const riskClear = riskMeasured(risk) && risk.hits.length === 0;
  const selected = stepPolicy(policy, meta, d.step, d.template);
  const { tier, fails, simple, cheap, tierWhy, scoreShift: shifted } = tierFor(d, ran, selected, plan, meta, level, { summary: scoreSummary(log), riskClear });
  if (fails >= policy.escalation.maxAttemptsPerStep) {
    return end({ action: "halt", reason: `${d.step} failed ${fails} times in a row. Last note: ${ran[ran.length - 1]?.result?.note ?? "none"}${reviewDiagnostic ? "." + reviewDiagnostic : ""}` });
  }

  // A continued run must not keep the outcome of an earlier end.
  if (meta.outcome) {
    delete meta.outcome;
    writeFileAtomic(p.meta, JSON.stringify(meta, null, 2) + "\n");
  }

  const target = dispatchTarget(selected, tier, hostOf(meta));
  let template = d.template ?? d.step;
  if (d.step === "manual-verify" && meta.chrome !== false) {
    if (target.provider === "openai") template = "manual-verify-openai";
    else if (hostOf(meta) === "codex") template = "manual-verify-headless";
  }
  const unsupported = dispatchProblem(policy, target, d.step, template);
  if (unsupported) return end({ action: "halt", reason: unsupported, steps: ran.length });
  const vars = {
    id, goal: meta.goal, verdict: d.verdict ?? "", artifacts: artifactsLine(p, policy), authority: authorityLine(p, policy, template),
    phase: d.phase === undefined ? "" : String(d.phase), lastPhase: d.lastPhase === undefined ? "" : String(d.lastPhase),
    retry: (d.retry ?? []).join(", "), uncommitted: (d.uncommitted ?? []).join(", "), failure: d.failure ?? "",
    unproven: (d.unproven ?? []).join(", ") || "none", browserRows: (d.browserRows ?? []).join(", ") || "none", evidence: d.evidenceNote ?? "",
    lessonMax: String(lessonLimits(policy).maxCandidates), lessonChars: String(lessonLimits(policy).maxChars),
    findings: d.findings ?? "",
  };
  // The working-directory rules of an isolated run (meta.isolated), the rendered template (the step defaults), then the
  // advisor rules for a listed template (advisor.enabled), then the rule tail (ADR-023): the chain defaults, the generic
  // defaults (prompts.suffix), the always-true step and chain files and rules/top.md last.
  const advisor = advisorOn(policy, template);
  const prompt = worktreeLine(policy, meta) + render(promptText(policy, template), vars).trim()
    + (advisor ? "\n\n" + render(promptText(policy, "advisor"), vars).trim() : "")
    + "\n\n" + ruleTail(policy, { chain, step: d.step, vars });
  const agent = dispatchAgent(policy, target, d.step);
  const entry = {
    n: ran.length + 1,
    step: d.step,
    template,
    skill: d.skill ?? policy.steps[d.step].skill,
    tier,
    ...target,
    reason: d.reason,
    tierWhy,
    simple,
    rigor: level,
    startedAt: Date.now(),
    // An OpenSpec step records the ticked rows of tasks.md instead of the plan-based fields.
    before: openspec ? { ticks: readOpenspec(p).tasks.complete } : { autoDone: plan.autoDone, ...beforeExtra(policy, template, plan) },
  };
  // The commit the step of an isolated run starts from: HEAD when the entry is created, after the step commit above.
  // A head that cannot be read (git missing, a timeout, no commit) halts before the step is logged: a step without a
  // startSha could not be rolled back.
  if (meta.isolated === true) {
    const head = runGit(["rev-parse", "HEAD"], { timeout: policy.isolation?.gitTimeoutMs });
    const startSha = head.status === 0 ? head.stdout.trim() : "";
    if (!SHA_RE.test(startSha)) {
      const why = head.timedOut ? `git timed out after ${policy.isolation?.gitTimeoutMs} ms`
        : head.status !== 0 ? `git rev-parse HEAD failed: ${gitMessage(head).replace(/\.$/, "")}`
          : `git rev-parse HEAD printed "${startSha.slice(0, 80)}"`;
      return end({ action: "halt", reason: `Cannot read the start commit of step ${entry.n} (${d.step}) of an isolated run: ${why}. Fix git in the run worktree, then run next again.`, steps: ran.length });
    }
    entry.startSha = startSha;
  }
  // Rollback restores these times. Review verification also uses them to detect an untouched artifact.
  if (meta.isolated === true || d.step === "plan-review" || d.step === "impl-review") entry.before.mtimes = fileTimes(p);
  if (d.verdict) entry.verdict = d.verdict; // the review verdict that caused this step
  if (d.step === "score") entry.advisory = true; // the score only advises: a failed attempt is neutral and uses no budget
  if (agent) entry.agent = agent; // the selected Claude agent type, retained for exact neutral replay
  if (advisor) entry.advisor = true; // the prompt carried the advisor rules (advisor.enabled); no consult is verified
  if (shifted) entry.scoreShift = shifted;
  if (cheap) entry.cheap = true; // the first-attempt drop survived the score shift, the clamp and the floor
  if (d.phase !== undefined) { entry.phase = d.phase; entry.lastPhase = d.lastPhase; }
  if (d.executor) entry.executor = d.executor;
  if (Array.isArray(d.retry)) entry.retry = d.retry;
  if (d.step === "manual-verify") {
    const copy = (rows) => rows.map(({ id: rid, text, done }) => ({ id: rid, text, done }));
    entry.browserEvidence = template === "manual-verify" ? "chrome" : "local";
    entry.before.manual = copy(manualRows(plan));
    entry.before.auto = copy(plan.phaseList.flatMap((ph) => ph.auto));
  }
  // The exact prompt, kept only while the step is pending, so a neutral rerun returns it unchanged; attachResult drops it.
  entry.pendingPrompt = prompt;
  if (policy.prompts.byFile === true) prepareHandoff(p, entry);
  if (target.claudeCaptureMode) entry.pendingCapture = claudeDispatchBinding(target.claudeCaptureMode, adapter);
  log.push(entry);
  writeLog(p.log, log);
  out({
    action: "run",
    ...visibility,
    change: id, root: ROOT, chain,
    n: entry.n,
    step: d.step,
    ...(agent ? { agent } : {}),
    host: hostOf(meta),
    ...target,
    reason: `${d.reason}; tier ${tier} (${tierWhy})`,
    ...publishHandoff(p, entry),
    resultFile: path.relative(ROOT, p.result),
  });
}

// Read-only, files only, no git: did /10x-archive move this change and stamp it archived.
function verifyArchive(id, flags, chain = "10x") {
  const root = archiveRoot(chain);
  const found = archiveDirs(id, chain);
  const clean = typeof flags.path === "string" ? flags.path.replace(/^\.\//, "").replace(/\/$/, "") : null;
  const selected = found.find((name) => clean === `${root}/${name}`);
  const candidates = selected ? [selected] : found;
  const dirs = [paths(id, null, chain).dir, ...candidates.map((name) => path.join(ROOT, root, name, "agent-smith"))];
  const logProblems = dirs.flatMap((dir) => readLog(path.join(dir, "run.jsonl"), { tolerant: true }).logProblems);
  const diagnostics = logProblems.length ? { logProblems } : {};
  const no = (reason, extra = {}) => out({ archived: false, reason, ...extra, ...diagnostics }, 1);
  if (chain === "openspec") verifyOpenspecArchive(id, flags, no, diagnostics);
  let name;
  if (flags.path !== undefined) {
    if (typeof flags.path !== "string") no("--path needs a folder");
    const m = flags.path.replace(/^\.\//, "").replace(/\/$/, "").match(/^context\/archive\/([^/\\]+)$/);
    if (!m || !archiveDirs(id).includes(m[1])) no(`--path is not an archive folder of ${id}`);
    name = m[1];
  } else {
    const found = archiveDirs(id);
    if (found.length > 1) {
      const folders = found.map((n) => `context/archive/${n}`);
      no(`More than one archive folder for ${id}: ${folders.join(", ")}. Pass --path.`, { ambiguous: folders });
    }
    name = found[0];
  }
  const p = paths(id);
  const stillThere = fs.existsSync(p.change);
  if (name === undefined) {
    const stamped = stillThere && frontmatterField(path.join(p.change, "change.md"), "status") === "archived";
    no(stamped
      ? `No archive folder for ${id}: context/changes/${id} is stamped archived but was not moved.`
      : `No archive folder for ${id} under context/archive/.`);
  }
  const rel = `context/archive/${name}`;
  const changeFile = path.join(ROOT, rel, "change.md");
  if (!fs.existsSync(changeFile)) no(`${rel}/change.md is missing.`);
  const status = frontmatterField(changeFile, "status");
  if (status !== "archived") no(`${rel}/change.md has status ${status === null ? "(none)" : status}, not archived.`);
  if (stillThere) no(`context/changes/${id} still exists next to ${rel}.`);
  const archivedAt = frontmatterField(changeFile, "archived_at");
  out({
    archived: true,
    ...diagnostics,
    path: rel,
    archivedAt: archivedAt === "null" ? null : archivedAt,
    report: fs.existsSync(path.join(ROOT, rel, "agent-smith/report.md")) ? `${rel}/agent-smith/report.md` : null,
  });
}

// verify-archive for an OpenSpec run (ADR-013 D5): archived when an archive folder of the id exists under
// openspec/changes/archive/ and openspec/changes/<id>/ is gone. OpenSpec stamps no status, so none is read. A --path
// that misses lists the archive folders of the id that do exist (a run that crossed midnight gets another date).
function verifyOpenspecArchive(id, flags, no, diagnostics) {
  const root = archiveRoot("openspec");
  const found = archiveDirs(id, "openspec");
  const others = (skip) => {
    const rest = found.filter((n) => n !== skip).map((n) => `${root}/${n}`);
    return rest.length ? ` Archive folders of ${id}: ${rest.join(", ")}.` : ` No archive folder of ${id} under ${root}/.`;
  };
  let name;
  if (flags.path !== undefined) {
    if (typeof flags.path !== "string") no("--path needs a folder");
    const clean = flags.path.replace(/^\.\//, "").replace(/\/$/, "");
    const m = clean.startsWith(`${root}/`) ? clean.slice(root.length + 1) : null;
    if (m === null || /[/\\]/.test(m) || !found.includes(m)) no(`--path ${clean} is not an archive folder of ${id}.${others(m)}`);
    name = m;
  } else {
    if (found.length > 1) {
      const folders = found.map((n) => `${root}/${n}`);
      no(`More than one archive folder for ${id}: ${folders.join(", ")}. Pass --path.`, { ambiguous: folders });
    }
    name = found[0];
  }
  const live = fs.existsSync(path.join(ROOT, "openspec/changes", id));
  if (name === undefined) {
    no(live ? `openspec/changes/${id} still exists and no archive folder of ${id} is under ${root}/, so the change is not archived.`
      : `No archive folder for ${id} under ${root}/.`);
  }
  const rel = `${root}/${name}`;
  if (live) no(`openspec/changes/${id} still exists next to ${rel}.`);
  out({
    archived: true,
    ...diagnostics,
    path: rel,
    report: fs.existsSync(path.join(ROOT, rel, "agent-smith/report.md")) ? `${rel}/agent-smith/report.md` : null,
  });
}

// Read-only: prints the churn numbers for a change.
function riskCommand(id, policy, chain = "10x") {
  const p = paths(id, null, chain);
  const meta = readMeta(p.meta, { id, goal: "" });
  const { entries: log, logProblems } = readLog(p.log, { tolerant: true });
  const r = measureRisk(p, meta, log, policy);
  out({ source: r.source, hot: r.hot, planPaths: r.planPaths, unclassified: r.unclassified, planHits: r.planHits, diffHits: r.diffHits, level: r.level, ...(logProblems.length ? { logProblems } : {}) });
}

// ---- compare --------------------------------------------------------------

// Read-only: compares the usage of a routed run with a baseline run of the same change.
// Each side is a run folder in its own checkout. Nothing is written, nothing is routed.

const BASELINE_PIN = { provider: "claude", model: "sonnet", effort: "high" };

// A figure counts only when it is a non-negative safe integer; run.jsonl may be edited by hand.
function validFigure(v) {
  return Number.isSafeInteger(v) && v >= 0;
}

// Floor division for BigInt (the built-in operator truncates toward zero).
function floorDivBig(a, b) {
  const q = a / b;
  return a % b !== 0n && (a < 0n) !== (b < 0n) ? q - 1n : q;
}

// Find the agent-smith folder of one side: the folder itself, the live change folder, then the archive. The chain picks
// the roots: context/changes and context/archive (10x), openspec/changes and openspec/changes/archive (OpenSpec).
function locateSide(dirArg, id, side, chain = "10x") {
  const base = path.resolve(ROOT, dirArg);
  const live = path.join(base, chain === "openspec" ? "openspec/changes" : "context/changes", id, "agent-smith");
  const archiveDir = path.join(base, archiveRoot(chain));
  let archived = [];
  try {
    archived = fs.readdirSync(archiveDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && isArchiveName(d.name, id, chain)).map((d) => d.name).sort();
  } catch { /* no archive folder */ }
  const hasLog = (dir) => fs.existsSync(path.join(dir, "run.jsonl"));
  const tried = [base, live, archived.length ? path.join(archiveDir, `${archived[0]}/agent-smith`) : path.join(archiveDir, `<date>-${id}/agent-smith`)];
  if (hasLog(base)) return { source: "folder", dir: base, alsoArchived: false };
  if (hasLog(live)) return { source: "changes", dir: live, alsoArchived: archived.length > 0 };
  if (archived.length > 1) {
    halt(`${side}: more than one archive folder for ${id} under ${archiveDir}: ${archived.join(", ")}. Pass the exact folder.`);
  }
  if (archived.length === 1 && hasLog(path.join(archiveDir, archived[0], "agent-smith"))) {
    return { source: "archive", dir: path.join(archiveDir, archived[0], "agent-smith"), alsoArchived: false };
  }
  return halt(`${side}: no run.jsonl found for ${id}. Looked in: ${tried.map((t) => path.join(t, "run.jsonl")).join(", ")}.`);
}

// `producedFile` is the score file of the policy compare loads: a produced file, dropped from inputFiles like plan.md.
// `prices` is the price table of that policy, so both sides are priced alike; null gives `cost: null`.
function readSide(dirArg, id, side, producedFile, chain = "10x", prices = null) {
  const found = locateSide(dirArg, id, side, chain);
  const { entries: log, logProblems } = readLog(path.join(found.dir, "run.jsonl"), { tolerant: true });
  const meta = readMeta(path.join(found.dir, "meta.json"), {});
  const steps = executed(log).map((entry) => ({ ...entry, ...accountingFor(entry) }));
  const coverage = usageCoverage(steps);
  const skipped = log.filter((e) => e.skipped).map((e) => (typeof e.step === "string" ? e.step : "unknown"));
  const figure = (key) => usageFigure(steps, key);
  // Tokens per model alias, and per tier as <model>/<effort>: byModel cannot show an effort move.
  const byModel = Object.create(null);
  const byTier = Object.create(null);
  const byProviderModel = Object.create(null);
  const byProviderTier = Object.create(null);
  const group = (groups, key, value) => { groups[key] = addFigures(Object.hasOwn(groups, key) ? groups[key] : 0, value); };
  for (const e of steps) {
    const v = e.usage?.totalTokens;
    if (!validFigure(v)) continue;
    const model = typeof e.model === "string" && e.model ? e.model : "unknown";
    const effort = typeof e.effort === "string" && e.effort ? e.effort : "unknown";
    group(byModel, model, v);
    group(byTier, `${model}/${effort}`, v);
    const providerModel = `${providerOf(e)}/${model}`;
    group(byProviderModel, providerModel, v);
    group(byProviderTier, `${providerModel}/${effort}`, v);
  }
  // The cost estimate at a blended rate: USD in total and per alias over priced steps, summed before rounding.
  let cost = null;
  if (prices) {
    const est = estimateCost(steps, prices);
    const usdByModel = Object.create(null);
    const usdByProviderModel = Object.create(null);
    for (const e of steps) {
      const usd = est.perEntry[e.n];
      const model = typeof e.model === "string" && e.model ? e.model : "unknown";
      if (!validFigure(e.usage?.totalTokens) || !Object.hasOwn(prices.usdPerMillionTokens, model)) continue;
      const addCost = (groups, key) => {
        const current = Object.hasOwn(groups, key) ? groups[key] : 0;
        groups[key] = current === null || usd === null || !Number.isFinite(current + usd) ? null : current + usd;
      };
      addCost(usdByModel, model);
      addCost(usdByProviderModel, `${providerOf(e)}/${model}`);
    }
    cost = {
      usd: est.priced ? roundUsd(est.usd) : null, priced: est.priced, withFigures: est.withFigures, unpriced: est.unpriced,
      byModel: Object.fromEntries(Object.entries(usdByModel).map(([m, v]) => [m, roundUsd(v)])),
      byProviderModel: Object.fromEntries(Object.entries(usdByProviderModel).map(([m, v]) => [m, roundUsd(v)])),
      ...(coverage.verified || coverage.transcript ? { scope: "enclosing-dispatch-routing-rate" } : {}),
    };
  }
  const changeDir = path.basename(found.dir) === "agent-smith" ? path.dirname(found.dir) : null;
  // The files a run produces are not inputs: plan.md and plan-brief.md for 10x; the planning artifacts os-propose writes
  // and the verdict os-verify writes for OpenSpec.
  const produced = new Set(chain === "openspec" ? ["proposal.md", "design.md", "tasks.md", "verify.md", producedFile] : ["plan.md", "plan-brief.md", producedFile]);
  let plan = null;
  let inputFiles = null;
  if (changeDir) {
    const pl = readPlan(path.join(changeDir, "plan.md"));
    if (pl.exists) plan = { phases: pl.phases, rows: pl.rows };
    try {
      inputFiles = fs.readdirSync(changeDir, { withFileTypes: true })
        .filter((d) => d.isFile() && !produced.has(d.name))
        .map((d) => d.name).sort();
    } catch { inputFiles = null; }
  }
  return {
    source: found.source,
    ...(logProblems.length ? { logProblems } : {}),
    dir: found.dir,
    goal: typeof meta.goal === "string" ? meta.goal : null,
    baseSha: typeof meta.baseSha === "string" ? meta.baseSha : null,
    rigor: meta.rigor?.level ?? null,
    outcome: meta.outcome?.action ?? null,
    provenance: isObject(meta.provenance) ? meta.provenance : null,
    steps: steps.length,
    usageCoverage: coverage,
    usageSteps: steps.map((entry) => ({ n: entry.n, step: entry.step, usage: entry.usage, tokenScope: entry.tokenScope, usageEvidence: entry.usageEvidence ?? null })),
    groupingScope: "enclosing-dispatch",
    skipped,
    failedAttempts: steps.filter(isFailure).length,
    plan,
    inputFiles,
    tokens: { ...figure("totalTokens"), byModel, byTier, byProviderModel, byProviderTier },
    cost,
    toolUses: figure("toolUses"),
    durationMs: figure("durationMs"),
    alsoArchived: found.alsoArchived,
    pinned: steps.length > 0 && steps.every((e) => providerOf(e) === BASELINE_PIN.provider && e.model === BASELINE_PIN.model && e.effort === BASELINE_PIN.effort),
  };
}

// The A9 decision on exact tokens. A target with at most 2 decimals is decided in exact integer math;
// any other target uses a float test with a relative slack that only absorbs the rounding of target * baseline.
function dropMet(diff, baseline, target) {
  const cents = Math.round(target * 100);
  if (cents / 100 === target) return BigInt(diff) * 10000n >= BigInt(cents) * BigInt(baseline);
  const right = target * baseline;
  return diff * 100 >= right - 4 * Number.EPSILON * Math.max(1, right);
}

// The exact drop rounded down to 2 decimals.
function dropPercentOf(diff, baseline) {
  return Number(floorDivBig(BigInt(diff) * 10000n, BigInt(baseline))) / 100;
}

function comparePair(id, flags, policy, chain = "10x") {
  // Flags and the target are checked before anything is read.
  for (const key of ["baseline", "routed", "format"]) {
    if (flags[key] !== undefined && typeof flags[key] !== "string") halt(`Missing value for --${key}.`);
  }
  if (flags.baseline === undefined) halt("compare needs --baseline <dir>: compare <change-id> --baseline <dir> [--routed <dir>] [--format md] [--unpinned].");
  if (flags.format !== undefined && flags.format !== "json" && flags.format !== "md") {
    halt(`Invalid --format ${flags.format}. Use json or md.`);
  }
  // --unpinned is checked like --archive of init: a bare flag or "true" turns it on, "false" turns it off.
  let unpinned = false;
  if (flags.unpinned !== undefined) {
    if (flags.unpinned === true || flags.unpinned === "true") unpinned = true;
    else if (flags.unpinned === "false") unpinned = false;
    else halt(`Invalid --unpinned ${flags.unpinned}. Use --unpinned, --unpinned true or --unpinned false.`);
  }
  let target = policy.compare?.targetDropPercent;
  if (target === undefined) target = null;
  if (target !== null && !(typeof target === "number" && Number.isFinite(target) && target >= 0 && target <= 100)) {
    halt(`Invalid compare.targetDropPercent ${JSON.stringify(target)}. Use null or a number from 0 to 100.`);
  }

  // The score file is produced by the run, so only the scorer-on arm of an A/B pair has it.
  const producedFile = scoreConfig(policy)?.file ?? "complexity.json";
  // Prices come from the policy of the project that runs compare, as the target does. Display only: no verdict reads them.
  const prices = priceTable(policy);
  const baseline = readSide(flags.baseline, id, "baseline", producedFile, chain, prices);
  const routed = readSide(typeof flags.routed === "string" ? flags.routed : ROOT, id, "routed", producedFile, chain, prices);

  const reasons = [];
  const warnings = [];
  // --unpinned waives only the pin: the baseline of a scorer A/B pair is a routed run with the scorer off.
  if (baseline.steps > 0 && !baseline.pinned && !unpinned) reasons.push("baseline-not-pinned");
  if (unpinned) warnings.push("baseline-unpinned");
  const sides = [["baseline", baseline], ["routed", routed]];
  const providers = new Set(sides.flatMap(([, side]) => Object.keys(side.tokens.byProviderModel).map((key) => key.split("/")[0])));
  if (providers.size > 1) warnings.push("cross-provider-raw-tokens");
  for (const [name, s] of sides) {
    if (s.logProblems?.length) reasons.push(`log-problems:${name}`);
    if (s.steps === 0) reasons.push(`no-steps:${name}`);
    if (s.outcome !== "done") reasons.push(`outcome-not-done:${name}`);
    if (s.steps > 0 && s.tokens.stepsWithFigures < s.steps) reasons.push(`usage-incomplete:${name}`);
    if ([s.tokens, s.toolUses, s.durationMs].some((figure) => figure.total === null)) reasons.push(`usage-overflow:${name}`);
  }
  const baselineComplete = baseline.steps > 0 && baseline.tokens.stepsWithFigures === baseline.steps;
  if (baselineComplete && baseline.tokens.total === 0) reasons.push("baseline-total-zero");

  if (baseline.goal !== routed.goal) warnings.push("goal-mismatch");
  if (baseline.baseSha !== routed.baseSha) warnings.push("baseSha-mismatch");
  if (baseline.skipped.length) warnings.push(`baseline-skipped-steps:${baseline.skipped.length}`);
  if (baseline.inputFiles && routed.inputFiles) {
    const differ = [
      ...baseline.inputFiles.filter((n) => !routed.inputFiles.includes(n)),
      ...routed.inputFiles.filter((n) => !baseline.inputFiles.includes(n)),
    ].sort();
    if (differ.length) warnings.push(`input-files-differ:${differ.join(",")}`);
  }
  for (const [name, s] of sides) if (s.alsoArchived) warnings.push(`archive-also-present:${name}`);
  // A step with a token figure and no price leaves that side's cost short; comparable does not read it.
  for (const [name, s] of sides) if (s.cost && s.cost.unpriced.length) warnings.push(`cost-incomplete:${name}`);
  // The expected set follows the flag, never baseline.pinned: a pinned baseline changes ladder, rigor and score by design.
  const expected = provenanceConfig(policy).expected[unpinned ? "unpinned" : "pinned"];
  warnings.push(...provenanceWarnings(sides.map(([name, s]) => [name, s.provenance]), expected));

  const verified = sides.some(([, side]) => side.usageCoverage.verified > 0);
  const legacy = sides.some(([, side]) => side.usageCoverage.legacy > 0);
  const transcript = sides.some(([, side]) => side.usageCoverage.transcript > 0);
  if ((verified && legacy) || (transcript && (legacy || verified))) reasons.push("usage-scope-mismatch");
  else if (transcript) reasons.push("transcript-usage-scope");
  else if (legacy) warnings.push("legacy-usage-scope");
  const comparable = reasons.length === 0;
  let dropPercent = null;
  let verdict = "not comparable";
  if (comparable) {
    const diff = baseline.tokens.total - routed.tokens.total;
    dropPercent = dropPercentOf(diff, baseline.tokens.total);
    if (unpinned) verdict = "unpinned";
    else verdict = target === null ? "target not set" : dropMet(diff, baseline.tokens.total, target) ? "met" : "not met";
  }
  const strip = ({ alsoArchived, pinned, ...rest }) => rest;
  return {
    change: id,
    baseline: strip(baseline),
    routed: strip(routed),
    pinned: baseline.pinned,
    comparable,
    reasons,
    warnings,
    dropPercent,
    targetDropPercent: target,
    verdict,
  };
}

// Markdown form of the same pair object, so the two outputs cannot disagree.
function compareMarkdown(pair) {
  const { baseline: b, routed: r } = pair;
  const row = (label, f) => `| ${label} | ${f(b)} | ${f(r)} |`;
  const list = (a) => (a.length ? a.join(", ") : "none");
  const shown = (value) => value === null ? "- (overflow)" : value;
  const withSteps = (key) => (s) => `${s[key].stepsWithFigures ? shown(s[key].total) : "-"} (${s[key].stepsWithFigures} of ${s.steps})`;
  const models = (s) => {
    const names = Object.keys(s.tokens.byModel).sort();
    return names.length ? names.map((m) => `${m} ${shown(s.tokens.byModel[m])}`).join(", ") : "none";
  };
  const tiers = (s) => {
    const names = Object.keys(s.tokens.byTier).sort();
    return names.length ? names.map((t) => `${t} ${shown(s.tokens.byTier[t])}`).join(", ") : "none";
  };
  // Cost rows print only when compare ran with prices; both sides are priced from the same table.
  const priced = b.cost !== null && r.cost !== null;
  const costCell = (s) => `${s.cost.usd === null ? "-" : `$${s.cost.usd.toFixed(2)}`} (${s.cost.priced} of ${s.cost.withFigures} priced)`;
  const costModels = (s) => {
    const names = Object.keys(s.cost.byModel).sort();
    return names.length ? names.map((m) => `${m} ${s.cost.byModel[m] === null ? "-" : `$${s.cost.byModel[m].toFixed(2)}`}`).join(", ") : "none";
  };
  return [
    `# Usage comparison: ${pair.change}`,
    "",
    "| | Baseline | Routed |",
    "| --- | --- | --- |",
    row("Outcome", (s) => s.outcome ?? "none"),
    row("Rigor", (s) => s.rigor ?? "none"),
    row("Steps", (s) => s.steps),
    row("Skipped", (s) => list(s.skipped)),
    row("Failed attempts", (s) => s.failedAttempts),
    row("Tokens", withSteps("tokens")),
    ...(priced ? [row("Cost (estimate)", costCell)] : []),
    row("Tool uses", withSteps("toolUses")),
    row("Duration (ms)", withSteps("durationMs")),
    row("Plan phases and rows", (s) => (s.plan ? `${s.plan.phases} and ${s.plan.rows}` : "none")),
    row("Source", (s) => s.source),
    row("Token coverage (verified / transcript / unavailable / legacy / missing)", (s) => { const c = s.usageCoverage; return `${c.verified} / ${c.transcript} / ${c.unavailable} / ${c.legacy} / ${c.missing}`; }),
    "",
    "Provider/model/tier groups describe the enclosing dispatch.",
    ...[["baseline", b], ["routed", r]].filter(([, s]) => s.tokens.stepsWithFigures > 0 && s.tokens.stepsWithFigures < s.steps).map(([name]) => `Token total for ${name} is a subtotal (incomplete coverage).`),
    ...[["baseline", b], ["routed", r]].flatMap(([name, s]) => s.usageSteps.filter((entry) => entry.usageEvidence?.status === "unavailable").map((entry) => `Unavailable ${name} step ${entry.n}: ${entry.usageEvidence.reason} — ${entry.usageEvidence.explanation}`)),
    ...(b.usageCoverage.transcript || r.usageCoverage.transcript ? [TRANSCRIPT_LIMITATION] : []),
    ...(priced && (b.cost.scope || r.cost.scope) ? ["Cost is a routing-rate approximation: child usage can be priced at the enclosing dispatch rate."] : []),
    ...(pair.warnings.includes("legacy-usage-scope") ? ["Legacy token figures have unverified scope."] : []),
    `Tokens by model, baseline: ${models(b)}`,
    `Tokens by model, routed: ${models(r)}`,
    `Tokens by tier, baseline: ${tiers(b)}`,
    `Tokens by tier, routed: ${tiers(r)}`,
    ...(priced ? [`Cost by model, baseline: ${costModels(b)}`, `Cost by model, routed: ${costModels(r)}`] : []),
    `Tokens by provider/model, baseline: ${Object.entries(b.tokens.byProviderModel).sort().map(([key, value]) => `${key} ${shown(value)}`).join(", ") || "none"}`,
    `Tokens by provider/model, routed: ${Object.entries(r.tokens.byProviderModel).sort().map(([key, value]) => `${key} ${shown(value)}`).join(", ") || "none"}`,
    "",
    `Baseline pinned to sonnet at high effort: ${pair.pinned ? "yes" : "no"}`,
    `Drop: ${pair.dropPercent === null ? "none" : `${pair.dropPercent}%`} (rounded down to 2 decimals; the verdict uses exact tokens)`,
    `Target: ${pair.targetDropPercent === null ? "not set" : `${pair.targetDropPercent}%`}`,
    `Verdict: ${pair.verdict}. Unit: raw tokens, a proxy for the weekly limit.${priced ? " Cost is an estimate at a blended rate and does not enter the verdict." : ""}`,
    ...(pair.warnings.includes("cross-provider-raw-tokens") ? ["Cross-provider token counts are raw; they are not normalized for tokenizer work or billing."] : []),
    `Reasons: ${list(pair.reasons)}`,
    `Warnings: ${list(pair.warnings)}`,
    ...[["baseline", b], ["routed", r]].flatMap(([side, run]) => (run.logProblems ?? []).map((problem) =>
      `Partial-log warning for ${side} at ${problem.file}${problem.line === null ? "" : ` line ${problem.line}`} — ${problem.reason}`)),
    "",
  ].join("\n");
}

function compareCommand(id, flags, policy, chain = "10x") {
  const pair = comparePair(id, flags, policy, chain);
  if (flags.format === "md") {
    process.stdout.write(compareMarkdown(pair));
    process.exit(0);
  }
  out(pair);
}

function statusAccounting(entry, change, chain, host) {
  const accounting = accountingFor(entry);
  const evidence = accounting.usageEvidence ?? null;
  const fields = { ...accounting, usageEvidence: evidence };
  const invocation = evidence?.invocation;
  if (host !== "claude" || providerOf(entry) !== "claude" || !isObject(entry.result) || entry.usage?.totalTokens !== undefined
      || evidence?.status !== "unavailable" || invocation?.host !== "claude" || !claudeCaptureSupported(evidence.hostVersion)
      || !claudePathId(invocation.sessionId) || !claudePathId(invocation.agentId)
      || !Number.isSafeInteger(entry.n) || entry.n < 1 || typeof entry.step !== "string" || !ID_RE.test(entry.step)) return fields;
  const router = { change, chain, n: entry.n, step: entry.step };
  if (evidence.source === "claude-transcript") fields.collectorInput = { mode: "transcript", router, invocation };
  if (evidence.source === "claude-native") fields.collectorInput = { mode: "telemetry", router, invocation, hostVersion: evidence.hostVersion };
  return fields;
}

function status(id, flags, chain = "10x", policy = null) {
  const p = paths(id, null, chain);
  // Plain OpenSpec status also reports a moved run as archived instead of printing an empty log.
  if (chain === "openspec" || flags.report) guardArchived(p, id);
  if (flags.report) {
    if (chain === "openspec") {
      if (!fs.existsSync(p.change)) halt(`No change folder openspec/changes/${id}.`);
    } else haltNoChangeMd(p, id);
  }
  const { meta: stored, problem } = flags.report ? { meta: mutationMeta(p), problem: null } : inspectMeta(p.meta);
  const recovery = problem ?? missingMetadataProblem(p, stored);
  const { entries: log, logProblems } = readLog(p.log, { tolerant: !flags.report });
  // The cost estimate, only when the merged policy prices a model; without prices status has no cost key.
  const prices = loadPrices();
  const normalized = executed(log).map((entry) => ({ ...entry, ...accountingFor(entry) }));
  const coverage = usageCoverage(normalized);
  const cost = prices ? estimateCost(normalized, prices) : null;
  const host = recovery ? null : hostOf(stored);
  const res = {
    change: id,
    ...(logProblems.length ? { logProblems } : {}),
    host,
    providerMode: recovery ? null : stored?.providerMode ?? "legacy",
    ...(recovery ? { metadataProblem: recovery } : {}),
    usageCoverage: coverage,
    tokens: usageFigure(normalized, "totalTokens"),
    toolUses: usageFigure(normalized, "toolUses"),
    durationMs: usageFigure(normalized, "durationMs"),
    groupingScope: "enclosing-dispatch",
    rigor: stored?.rigor?.level ?? null,
    ...prCommentField(stored),
    steps: log.map((e) => e.skipped ? {
      skipped: true, step: e.step, reason: e.reason, rigor: e.rigor ?? null, afterN: e.afterN ?? null, risk: e.risk ?? null,
      ...(e.score ? { score: e.score } : {}),
    } : ({
      n: e.n, step: e.step, template: e.template ?? null, provider: providerOf(e), model: e.model, effort: e.effort, simple: e.simple ?? null,
      ...(providerOf(e) === "openai" ? { profile: e.profile ?? null, permissions: e.permissions ?? null } : {}),
      ...(providerOf(e) === "openai" && typeof e.result?.resolvedModel === "string" ? { resolvedModel: e.result.resolvedModel } : {}),
      ok: e.ok ?? null, verified: e.verified ?? null, note: e.result?.note ?? null, reason: e.reason,
      ...statusAccounting(e, id, chain, host),
      ...(cost ? { cost: typeof cost.perEntry[e.n] === "number" ? roundUsd(cost.perEntry[e.n]) : null } : {}),
      ...(e.step === "manual-verify" ? {
        ticked: e.ticked?.length ?? 0,
        unproven: e.unproven?.length ?? 0,
        proved: (Array.isArray(e.proved) ? e.proved : []).reduce((acc, r) => {
          const kind = isObject(r) && typeof r.kind === "string" ? r.kind : "other";
          acc[kind] = (acc[kind] ?? 0) + 1;
          return acc;
        }, {}),
        pending: Array.isArray(e.pending) ? e.pending.length : 0,
        ...(Array.isArray(e.browserRows) ? { browserRows: e.browserRows.length } : {}),
        ...(isObject(e.unprovenWhy) ? { unprovenWhy: e.unprovenWhy } : {}),
      } : {}),
      ...(e.score ? { score: e.score } : {}),
      ...(e.invalid ? { invalid: e.invalid } : {}),
      ...(e.scoreShift ? { scoreShift: e.scoreShift } : {}),
      ...(typeof e.agent === "string" ? { agent: e.agent } : {}),
      // The number of neutral reruns after orchestrator faults (limits.maxNeutralRetries), only when there was one.
      ...(Array.isArray(e.neutralRetries) && e.neutralRetries.length > 0 ? { neutralRetries: e.neutralRetries.length } : {}),
      ...(isObject(e.review) ? { review: e.review } : {}),
      ...(typeof e.commit === "string" ? { commit: e.commit.slice(0, 7) } : {}),
      ...(Array.isArray(e.swept) && e.swept.length > 0 ? { swept: e.swept } : {}),
      ...(typeof e.rolledBack === "string" ? { rolledBack: e.rolledBack } : {}),
      ...(typeof e.kept === "string" ? { kept: e.kept } : {}),
    })),
  };
  // status stays usable on a broken policy; the fault shows here, and init, next and usage halt on it.
  const policyProblem = policyProblems(policy, false) ?? (recovery ? null : selectionProblem(policy, stored ?? {})) ?? promptProblem(policy);
  if (policyProblem) res.policyProblem = policyProblem;
  if (cost) {
    res.cost = {
      usd: cost.priced ? roundUsd(cost.usd) : null, currency: "USD", rate: "blended",
      priced: cost.priced, withFigures: cost.withFigures, unpriced: cost.unpriced,
      ...(coverage.verified || coverage.transcript ? { scope: "enclosing-dispatch-routing-rate" } : {}),
    };
  }
  // The OpenSpec state the router reads from files, as the contract test compares it with `openspec instructions apply`.
  if (chain === "openspec") {
    const os = readOpenspec(p);
    res.openspec = { planningComplete: os.planningComplete, tasks: { total: os.tasks.total, complete: os.tasks.complete } };
  }
  if (flags.report) {
    cleanupStateTemps(p.dir);
    res.report = writeReport(p, id, stored ?? { id, goal: "" }, log);
  }
  out(res);
}

// ---- late usage figure ------------------------------------------------------

// The three flags of `usage` and the figure key each one sets.
const USAGE_FLAGS = [["tokens", "totalTokens"], ["tool-uses", "toolUses"], ["duration-ms", "durationMs"]];

// Attaches a usage figure that reached the orchestrator after `next` ran to executed step <n>. A refusal prints
// { action: "usage", attached: false, n, reason }, exits 1 and writes nothing. A figure is never overwritten.
function usageCommand(id, rest, flags, policy, chain, meta) {
  const refuse = (reason, n = null) => out({ action: "usage", attached: false, n, reason }, 1);
  // Arguments first, before anything is read. <n> directly follows the change id; a flag there is no step number.
  const rawN = rest[0];
  if (typeof rawN !== "string" || !/^[1-9]\d*$/.test(rawN) || !Number.isSafeInteger(Number(rawN))) {
    refuse("Usage: route.mjs usage <change-id> <n> (--usage-file <path> | --tokens N [--tool-uses N] [--duration-ms N]) [--chain 10x|openspec]; <n> is the step number, a positive integer that directly follows the change id.");
  }
  const n = Number(rawN);
  const structured = flags["usage-file"] !== undefined;
  let payload;
  let accounting;
  let usage;
  if (structured) {
    if (typeof flags["usage-file"] !== "string" || !flags["usage-file"].trim()) refuse("--usage-file needs a local file path.", n);
    if (USAGE_FLAGS.some(([flag]) => flags[flag] !== undefined)) refuse("--usage-file cannot be mixed with numeric usage flags.", n);
    try {
      payload = JSON.parse(readBoundedFile(path.resolve(ROOT, flags["usage-file"]), { root: ROOT }));
    } catch {
      refuse("--usage-file must be a bounded, stable regular JSON file within the run root.", n);
    }
    if (!isObject(payload) || payload.change !== id || payload.chain !== chain || payload.n !== n || typeof payload.step !== "string") {
      refuse("--usage-file change, chain, n and step must identify this completed invocation.", n);
    }
    accounting = normalizeAccounting(payload.usage, payload.usageEvidence);
    if (!isDeepStrictEqual(cleanUsage(payload.usage), payload.usage) || !["verified", "transcript"].includes(accounting.usageEvidence?.status)) {
      refuse("--usage-file requires valid numeric usage and verified or transcript accounting evidence.", n);
    }
    usage = accounting.usage;
  } else {
    const raw = {};
    for (const [flag, key] of USAGE_FLAGS) {
      if (flags[flag] === undefined) continue;
      const v = flags[flag];
      if (typeof v !== "string" || !/^\d+$/.test(v) || !Number.isSafeInteger(Number(v))) {
        refuse(`--${flag} needs a non-negative integer, got ${v === true ? "no value" : JSON.stringify(v)}.`, n);
      }
      raw[key] = Number(v);
    }
    usage = cleanUsage(raw);
    if (!usage) refuse("Give at least one of --tokens, --tool-uses and --duration-ms, or --usage-file.", n);
  }

  const p = paths(id, policy, chain);
  guardArchived(p, id, chain);
  if (chain === "openspec" && !fs.existsSync(p.change)) refuse(missingChangeReason(id), n);
  if (!fs.existsSync(p.log)) refuse(`No run log for ${id}.`, n);
  const { entries: log } = readLog(p.log);
  const entry = executed(log).find((e) => e.n === n);
  if (!entry) refuse(`Step ${n} is not logged.`, n);
  if (!isObject(entry.result)) refuse(`Step ${n} (${entry.step}) has no result yet; put the figure in its result file.`, n);
  let evidence;
  if (structured) {
    const recorded = normalizeAccounting(entry.usage, entry.usageEvidence).usageEvidence;
    const identity = cleanInvocation(recorded?.invocation);
    if (payload.step !== entry.step || !identity || !isDeepStrictEqual(identity, accounting.usageEvidence.invocation)
        || recorded.source !== accounting.usageEvidence.source || recorded.hostVersion !== accounting.usageEvidence.hostVersion
        || (entry.usage?.totalTokens === undefined && identity.host === "claude" && !claudeCaptureSupported(recorded.hostVersion))) {
      refuse("Structured usage must match the recorded host invocation and step exactly.", n);
    }
    for (const key of ["toolUses", "durationMs"]) {
      if (Object.hasOwn(usage, key) && usage[key] !== entry.usage?.[key]) {
        refuse(`Structured usage cannot fill or replace ${key}.`, n);
      }
    }
    if (entry.usage?.totalTokens !== undefined && entry.usage.totalTokens !== usage.totalTokens) {
      refuse("A recorded token total is never overwritten.", n);
    }
    evidence = accounting.usageEvidence;
    usage = { ...entry.usage, totalTokens: usage.totalTokens };
    if (entry.usage?.totalTokens !== undefined) {
      if (isDeepStrictEqual(entry.usage, usage) && isDeepStrictEqual(entry.usageEvidence, evidence)) {
        out({ action: "usage", attached: true, n, step: entry.step, usage, usageEvidence: evidence, unchanged: true, report: null, commit: null });
      }
      refuse("An existing token measurement and its evidence are immutable.", n);
    }
  } else {
    if (entry.usageEvidence !== undefined) refuse("A recorded evidence contract requires --usage-file.", n);
    if (entry.usage !== undefined) {
      if (isDeepStrictEqual(entry.usage, usage)) out({ action: "usage", attached: true, n, step: entry.step, usage, unchanged: true, report: null, commit: null });
      refuse(`Step ${n} (${entry.step}) already has the figure ${JSON.stringify(entry.usage)}; a figure is never overwritten.`, n);
    }
  }
  const base = { action: "usage", attached: true, n, step: entry.step, usage, ...(evidence ? { usageEvidence: evidence } : {}) };
  const ended = isObject(meta.outcome);
  // The archive state: the run is done, started with --archive, and the folder is committed for /10x-archive. Everything
  // is checked before the first write, because the write dirties the folder and only a commit cleans it again.
  const archiveState = ended && meta.outcome.action === "done" && meta.archive === true;
  if (archiveState) {
    const why = lateUsagePrecheck(p, id, meta, policy);
    if (why) refuse(why, n);
  }
  const oldBytes = archiveState ? [p.log, p.report].map((file) => [file, fs.existsSync(file) ? fs.readFileSync(file) : null]) : [];
  cleanupStateTemps(p.dir);
  entry.usage = usage;
  if (evidence) entry.usageEvidence = evidence;
  entry.usageLate = true;
  writeLog(p.log, log);
  // An ended run has a report; rewrite it so the Tokens column, the totals and the cost include the figure.
  let report = null;
  let reportError;
  if (ended) {
    try { report = writeReport(p, id, meta, log); } catch (e) { reportError = e.message; }
  }
  if (!archiveState) out({ ...base, unchanged: false, report, ...(reportError ? { reportError } : {}), commit: null });

  // The archive state: commit the folder before the archive subagent starts. A failure before the commit exists puts
  // the old bytes back, so the folder stays as committed (the router has already unstaged its own add).
  const restore = () => {
    const failures = [];
    for (const [file, bytes] of oldBytes) {
      try {
        if (bytes === null) {
          try { fs.unlinkSync(file); } catch (error) { if (error.code !== "ENOENT") throw error; }
        } else writeFileAtomic(file, bytes);
      } catch (error) { failures.push(`${file}: ${error.message}`); }
    }
    if (failures.length) throw new Error(`Late-usage recovery incomplete: ${failures.join("; ")}. Inspect the run files before retrying.`);
  };
  if (reportError) {
    restore();
    refuse(`report.md was not written: ${reportError}. The figure was not kept; the change folder is as committed.`, n);
  }
  const res = lateUsageCommit(p, id, policy, n);
  if (res.error && !res.made) {
    restore();
    refuse(`${res.error} The figure was not kept; the change folder is as committed.`, n);
  }
  out({
    ...base, unchanged: false, report, commit: res.commit ? res.commit.slice(0, 7) : null,
    ...(res.error ? { reason: res.error } : {}),
  });
}

// ---- chain ----------------------------------------------------------------

const CHAINS = ["10x", "openspec"];

// The chain an earlier init stored for this id: the meta.json of openspec/changes/<id>/agent-smith/ or, when the live
// folder is gone, of its archive folder. { chain: "openspec" | null, live, tenx }; a 10x run stores no chain key, so
// `tenx` is true when a live 10x run holds its own agent-smith/meta.json, and only then does --chain openspec contradict it.
// An archived OpenSpec run does not claim a name that a 10x change uses, live (context/changes/<id>/) or archived
// (context/archive/<date>-<id>/), so the 10x skill, which never passes --chain, keeps reaching its own change.
function storedChain(id, allowDamaged) {
  const p = paths(id, null, "openspec");
  const isOpenspec = (file) => (allowDamaged ? inspectMeta(file).meta : readMeta(file, null))?.chain === "openspec";
  const tenx = fs.existsSync(paths(id, null, "10x").meta);
  if (fs.existsSync(p.change)) return { chain: isOpenspec(p.meta) ? "openspec" : null, live: true, tenx };
  if (fs.existsSync(path.join(ROOT, "context/changes", id)) || archiveDirs(id, "10x").length) return { chain: null, live: false, tenx };
  const root = archiveRoot("openspec");
  const moved = archiveDirs(id, "openspec").some((name) => isOpenspec(path.join(ROOT, root, name, "agent-smith/meta.json")));
  return { chain: moved ? "openspec" : null, live: false, tenx };
}

// The chain of this command. A --chain that contradicts the stored chain halts. Without the flag the stored chain
// applies, else 10x. init without the flag halts on a live OpenSpec run; on a name only an archived OpenSpec run
// holds it resolves to openspec, so the archive guard halts it as archived.
function resolveChain(cmd, id, flags) {
  const allowDamaged = flags.chain === "openspec" && (cmd === "verify-archive" || (cmd === "status" && !flags.report));
  const stored = storedChain(id, allowDamaged);
  if (flags.chain === undefined) {
    if (cmd === "init" && stored.chain === "openspec" && stored.live) {
      halt(`Change ${id} is an OpenSpec run: openspec/changes/${id}/agent-smith/meta.json holds chain "openspec". A 10x init does not apply; resume it with --chain openspec. Nothing was written.`);
    }
    return stored.chain ?? "10x";
  }
  if (stored.chain !== null && flags.chain !== stored.chain) {
    halt(`Change ${id} is an OpenSpec run (its agent-smith/meta.json holds chain "openspec"), so --chain ${flags.chain} does not apply. Drop --chain or pass --chain openspec.`);
  }
  if (flags.chain === "openspec" && stored.chain === null && stored.tenx) {
    halt(`Change ${id} is a 10x run (context/changes/${id}/agent-smith/meta.json exists), so --chain openspec does not apply. Drop --chain or pass --chain 10x. Nothing was written.`);
  }
  return flags.chain;
}

// ---- main -----------------------------------------------------------------

// The flags init reads; any other flag halts it.
const INIT_FLAGS = ["goal", "rigor", "archive", "chrome", "chain", "host", "provider-mode", "pr-comment"];

async function main() {
  const [cmd, id, ...rest] = process.argv.slice(2);
  if (!cmd || !id || !/^[a-z0-9][a-z0-9-]*$/.test(id)) {
    halt("Usage: route.mjs next <change-id> [--agent-id <id>] | init|status|risk <change-id> [--goal text] [--rigor level] [--host claude|codex] [--provider-mode claude|codex|split] [--archive] [--chrome [false]] [--pr-comment [false]] [--report] | usage <change-id> <n> (--usage-file <path> | --tokens N [--tool-uses N] [--duration-ms N]) | verify-archive <change-id> [--path <p>] | compare <change-id> --baseline <dir> [--routed <dir>] [--format md] [--unpinned]; every command takes [--chain 10x|openspec]");
  }
  const flags = parseFlags(rest, ["goal"]);
  // --chain is checked before anything is read.
  if (flags.chain !== undefined && !CHAINS.includes(flags.chain)) {
    halt(`Invalid --chain ${flags.chain === true ? "(no value)" : flags.chain}. Use one of: ${CHAINS.join(", ")}.`);
  }
  if (cmd === "init" && !ID_RE.test(id)) {
    halt(`Change id ${id} exceeds the maximum of 100 characters for init. Nothing was written.`);
  }
  if (flags.host !== undefined && (cmd !== "init" || !["claude", "codex"].includes(flags.host))) {
    halt("--host is an init option and needs claude or codex. Nothing was written.");
  }
  if (flags["pr-comment"] !== undefined && cmd !== "init") {
    halt("--pr-comment is an init option. Nothing was written.");
  }
  const requestedMode = flags["provider-mode"];
  if (requestedMode !== undefined && (cmd !== "init" || !["claude", "codex", "split"].includes(requestedMode))) {
    halt("--provider-mode is an init option and needs claude, codex or split. Nothing was written.");
  }
  const policy = loadPolicy();
  // A malformed cap, ladder or tier halts before the chain, the run lock or any write.
  if (["init", "next", "usage"].includes(cmd)) {
    const bad = policyProblems(policy, false) ?? promptProblem(policy) ?? ruleProblem(policy);
    if (bad) halt(bad);
  }
  const chain = resolveChain(cmd, id, flags);
  // openspec/changes/archive/ is OpenSpec's archive root, so the name archive cannot be an OpenSpec change.
  if (chain === "openspec" && id === "archive") {
    halt("The change name archive is reserved: openspec/changes/archive/ is OpenSpec's archive folder. Use another name. Nothing was written.");
  }
  if (["next", "usage"].includes(cmd) || (cmd === "status" && flags.report)) acquireRunLock(id, chain);

  if (cmd === "init") {
    const levels = rigorLevels(policy);
    // --rigor is checked before anything is written.
    if (flags.rigor !== undefined && (typeof flags.rigor !== "string" || !levels.includes(flags.rigor))) {
      halt(`Invalid --rigor ${flags.rigor === true ? "(no value)" : flags.rigor}. Use one of: ${levels.join(", ")}.`);
    }
    // --archive is checked before anything is written: a bare flag or "true" turns it on, "false" turns it off.
    let archive;
    if (flags.archive !== undefined) {
      if (flags.archive === true || flags.archive === "true") archive = true;
      else if (flags.archive === "false") archive = false;
      else halt(`Invalid --archive ${flags.archive}. Use --archive, --archive true or --archive false.`);
    }
    // --chrome is checked before anything is written, like --archive: a bare flag or "true" stores true, "false" stores false.
    // Chrome is on by default, so only a stored false turns the Chrome rules off; a resume without the flag keeps the value.
    let chrome;
    if (flags.chrome !== undefined) {
      if (flags.chrome === true || flags.chrome === "true") chrome = true;
      else if (flags.chrome === "false") chrome = false;
      else halt(`Invalid --chrome ${flags.chrome}. Use --chrome, --chrome true or --chrome false.`);
    }
    let prComment;
    if (flags["pr-comment"] !== undefined) {
      if (flags["pr-comment"] === true || flags["pr-comment"] === "true") prComment = true;
      else if (flags["pr-comment"] === "false") prComment = false;
      else halt(`Invalid --pr-comment ${flags["pr-comment"]}. Use --pr-comment, --pr-comment true or --pr-comment false.`);
    }
    // A flag init does not read (a typo such as --gaol) would take the next word as its value and start
    // the run without it, so it halts before anything is written.
    const unknown = Object.keys(flags).filter((k) => k !== "_" && !INIT_FLAGS.includes(k));
    if (unknown.length) {
      halt(`Unknown flag(s) for init: ${unknown.map((k) => `--${k}`).join(", ")}. init reads: ${INIT_FLAGS.map((k) => `--${k}`).join(", ")}. Nothing was written.`);
    }
    // Words that belong to no flag (an unquoted goal) halt before anything is written.
    if (flags._.length) {
      halt(`Unexpected argument(s) after the flags: ${flags._.join(" ")}. Quote the goal: --goal "<text>". Nothing was written.`);
    }
    const p = paths(id, null, chain);
    const archived = archiveDirs(id, chain).map((name) => `${archiveRoot(chain)}/${name}`);
    if (fs.existsSync(p.change) && archived.length) {
      halt(`Change ${id} has a live folder ${path.relative(ROOT, p.change)} next to archive folder(s) ${archived.join(", ")}. Nothing was written.`);
    }
    acquireRunLock(id, chain);
    guardArchived(p, id);
    if (chain === "openspec") {
      // The router never creates the change (D3), and a 10x change of the same name would collide (D8).
      if (!fs.existsSync(p.change)) halt(`${missingChangeReason(id)} Nothing was written.`);
      if (fs.existsSync(path.join(ROOT, "context/changes", id))) {
        halt(`context/changes/${id}/ exists: a 10x change already uses the name ${id}. An OpenSpec run needs a name no 10x change uses. Nothing was written.`);
      }
    }
    if (chain !== "openspec") haltNoChangeMd(p, id);
    const stored = mutationMeta(p);
    const { entries: log } = readLog(p.log);
    const prev = stored ?? {};
    const host = flags.host ?? hostOf(prev);
    const existing = stored !== null;
    if (existing && host !== hostOf(prev)) {
      halt(`Run host is ${hostOf(prev)}; --host ${host} cannot resume it. Use the original host or a new change. Nothing was written.`);
    }
    if (existing && requestedMode !== undefined && requestedMode !== prev.providerMode) {
      halt(`Run provider mode is ${prev.providerMode ?? "legacy (ladder-driven)"}; --provider-mode ${requestedMode} cannot resume it. Nothing was written.`);
    }
    const selection = { ...prev, host, chain, ...(existing ? {} : { providerMode: requestedMode ?? host }) };
    const neutralReplay = neutralPending(p, log, policy) ? executed(log).at(-1) : null;
    const incompatible = selectionProblem(policy, selection, !neutralReplay);
    if (incompatible) halt(incompatible);
    // No flag keeps the stored value, so a resume of an archive run is checked again.
    if ((archive ?? prev.archive) === true) {
      const timeout = policy.archive?.gitTimeoutMs;
      const inside = runGit(["rev-parse", "--is-inside-work-tree"], { timeout });
      if (inside.status !== 0 || inside.stdout.trim() !== "true") {
        halt(`${notWorkTree(inside, timeout)} Nothing was written.`);
      }
      const ignored = ignoredProbePaths(id, { timeout, chain });
      if (ignored.length) {
        halt(`--archive needs git to track the change folder, but git ignores ${ignored.join(", ")}. Fix .gitignore or run without --archive. Nothing was written.`);
      }
    }
    // Run isolation (isolation.require true) is checked before anything is written. meta.isolated and meta.branch are
    // set only at an init whose log has no executed entry, so a run is isolated from its first step or not at all.
    // The Claude capture gate (claudeCapture.require) follows it, before any write.
    const fresh = executed(log).length === 0;
    const branch = isolationOn(policy) ? isolationCheck(id, policy, prev, fresh, chain) : null;
    const capture = await claudeUsagePreflight(policy, selection, neutralReplay, id, chain);
    if (capture.stop) halt(capture.stop);
    initPermissionWarnings(policy, selection, neutralReplay);
    await initUsageWarning(policy, selection, neutralReplay, capture.warning);
    cleanupStateTemps(p.dir);
    fs.mkdirSync(p.dir, { recursive: true });
    // An empty, blank or valueless --goal keeps the stored goal.
    const goal = typeof flags.goal === "string" && flags.goal.trim() ? flags.goal : typeof prev.goal === "string" ? prev.goal : "";
    // Keep every stored field (rigor and whatever later changes add); a stored rigor that is no object is dropped.
    const meta = { ...prev, id, goal, host, ...(existing ? {} : { providerMode: selection.providerMode }) };
    if (!isObject(prev.rigor)) delete meta.rigor;
    if (archive !== undefined) meta.archive = archive;
    if (chrome !== undefined) meta.chrome = chrome;
    if (prComment !== undefined) meta.prComment = prComment;
    // Only an OpenSpec run carries a chain key; a 10x meta.json stays as it was.
    if (chain === "openspec") meta.chain = "openspec";
    if (branch !== null && fresh) { meta.isolated = true; meta.branch = branch; }
    if (flags.rigor !== undefined) {
      // On resume --rigor can raise the requested level, never lower it.
      const old = isObject(prev.rigor) && levels.includes(prev.rigor.requested) ? prev.rigor.requested : flags.rigor;
      meta.rigor = { ...meta.rigor, requested: maxLevel(levels, old, flags.rigor) };
    }
    // The commit the run started from: churn is counted up to it. Set once, kept on resume.
    if (!(typeof meta.baseSha === "string" && SHA_RE.test(meta.baseSha))) {
      delete meta.baseSha;
      const head = (gitOut(["rev-parse", "HEAD"]) ?? "").trim();
      if (SHA_RE.test(head)) meta.baseSha = head;
    }
    // What the run runs with: recorded at the first init of a run with no executed step, kept on resume, never
    // rewritten. A run with executed steps and no record (started before provenance existed) gets none.
    if (meta.provenance === undefined && executed(log).length === 0) {
      const record = provenanceRecord(policy, meta);
      if (record) meta.provenance = record;
    }
    writeFileAtomic(p.meta, JSON.stringify(meta, null, 2) + "\n");
    // The start commit of an isolated run, after baseSha and the meta.json write and before the first entry exists.
    if (meta.isolated === true && !Object.hasOwn(meta, "startCommit") && executed(log).length === 0) {
      startCommit(p, id, meta, policy);
    }
    await next(id, policy, chain, log);
  } else if (cmd === "next") {
    await next(id, policy, chain, null, flags["agent-id"]);
  } else if (cmd === "status") {
    status(id, flags, chain, policy);
  } else if (cmd === "risk") {
    riskCommand(id, policy, chain);
  } else if (cmd === "usage") {
    const stored = mutationMeta(paths(id, policy, chain)) ?? { id, goal: "" };
    const bad = selectionProblem(policy, stored, false);
    if (bad) halt(bad);
    usageCommand(id, rest, flags, policy, chain, stored);
  } else if (cmd === "verify-archive") {
    verifyArchive(id, flags, chain);
  } else if (cmd === "compare") {
    compareCommand(id, flags, policy, chain);
  } else {
    halt(`Unknown command ${cmd}`);
  }
}

try {
  await main();
} catch (e) {
  // Never a stack trace: a bad policy or a bad file ends the run with JSON.
  let reason = `Router error: ${e instanceof Error ? e.message : String(e)}`;
  // A rollback made earlier in this call is undone, as on any other halt, so the partial edits stay for a human.
  if (undoOnError) {
    const undo = undoOnError;
    undoOnError = null;
    try { reason = undo(reason); } catch (u) {
      reason += ` The rollback was not undone: ${u instanceof Error ? u.message : String(u)}`;
    }
  }
  halt(reason);
}
