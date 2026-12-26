import { cleanReportNote, reviewFindings, lessonLimits } from "../../../shared/scripts/flow.mjs";
import fs from "node:fs";
import { pluginIdentity } from "../../../shared/scripts/plugin-identity.mjs";
import path from "node:path";
import {
  ROOT, mtime, frontmatterField, executed, lastIdx, trailingFailures, goalClass, isObject, riskMeasured, runGit,
} from "../../../shared/scripts/state.mjs";
import { timedFile, matchesCheckout, gitMessage } from "../../../shared/scripts/isolation.mjs";
import { readPlan, readReview, openFindingsConfig, openCounts } from "./state.mjs";
import { readText, preplanFile, preplanNext, readComplexity, scoreNext, scoreSummary, replanNext } from "./preplan.mjs";
import {
  verifyImplement, executorNext, retryRows, unprovenTicks, retryNext, reviewWarning, doneNotes, withoutEvidence,
  manualUnprovenIds, manualUnprovenWhyRows, manualVerifyNext, mergedReasons, manualNotProvedRows, verifyManual, CODE_REPLANS, codeReplanNext,
  verifyCodeReplan,
} from "./steps.mjs";

// The "Lesson candidates" section: the cleaned candidates of every approved impl-review entry, in log order, repeats dropped.
// Nothing here runs /10x-lesson; the human pastes a command. No candidates, no lines.
function lessonLines(log, oneLine) {
  const seen = new Set();
  const bullets = [];
  for (const e of log) {
    if (e.step !== "impl-review" || e.ok !== true) continue;
    const list = e.signals?.lessonCandidates;
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (typeof item !== "string") continue;
      const seed = oneLine(item);
      const key = seed.toLowerCase();
      if (!seed || seen.has(key)) continue;
      seen.add(key);
      bullets.push(`- \`/10x-lesson ${seed}\` (step ${e.n})`);
    }
  }
  if (!bullets.length) return [];
  return [
    "## Lesson candidates",
    "",
    "Candidates from the implementation review. Run a command yourself; the pipeline never runs `/10x-lesson`.",
    "",
    ...bullets,
    "",
  ];
}

// The complexity score section, from log entries only: the summary of the ok score entry or the skip entry, then one
// line per entry whose tier the score moved. No summary, no section.
function complexityLines(fullLog) {
  const summary = scoreSummary(fullLog);
  if (!summary) return [];
  const source = executed(fullLog).find((e) => e.step === "score" && e.ok && e.score === summary);
  const factors = isObject(summary.factors) ? Object.entries(summary.factors).map(([name, value]) => `${name} ${value}`).join(", ") : "-";
  const shifts = executed(fullLog).filter((e) => isObject(e.scoreShift)).map((e) => {
    const s = e.scoreShift;
    return `- ${e.step} ${s.shift > 0 ? "+" : ""}${s.shift}${s.effective ? "" : " not applied (clamp or floor)"} (step ${e.n})`;
  });
  return [
    "## Complexity score",
    "",
    `Scores: cognitive ${summary.cognitive}, execution ${summary.execution} (${factors})`,
    `Confidence: ${summary.confidence} · Unknowns: ${summary.unknowns}`,
    `Source: ${source ? `score step ${source.n}` : "an existing complexity file, trusted as-is"}`,
    "",
    ...(shifts.length
      ? ["Tier shifts (cognitive moves plan, execution moves implement; one rung each):", "", ...shifts]
      : ["No tier shift."]),
    "",
  ];
}

// The "Manual checks" section, from log entries only: the rows the last manual-verify entry counts as proved, grouped by
// evidence kind, then the rows it left pending with the merged reasons. Titles come from the first entry's baseline.
// No manual-verify entry, no section.
function manualCheckLines(log, oneLine) {
  const runs = log.filter((e) => e.step === "manual-verify");
  if (!runs.length) return [];
  const last = runs[runs.length - 1];
  const base = Array.isArray(runs[0].before?.manual) ? runs[0].before.manual : [];
  const titles = new Map(base.filter((r) => isObject(r) && typeof r.id === "string").map((r) => [r.id, String(r.text ?? "")]));
  const label = (id) => {
    const text = withoutEvidence(oneLine(titles.get(id) ?? ""));
    const title = text === id ? "" : text.startsWith(`${id} `) ? text.slice(id.length + 1) : text;
    return `${oneLine(id)}${title ? ` ${title}` : ""}`;
  };
  const browser = new Set((Array.isArray(last.browserRows) ? last.browserRows : []).filter((id) => typeof id === "string"));
  const mark = (id) => (browser.has(id) ? " [browser row]" : "");
  const proved = (Array.isArray(last.proved) ? last.proved : []).filter((r) => isObject(r) && typeof r.id === "string");
  const kinds = [...new Set(proved.map((r) => String(r.kind ?? "other")))];
  const provedRows = kinds.flatMap((kind) => proved.filter((r) => String(r.kind ?? "other") === kind)
    .map((r) => `- ${label(r.id)}${mark(r.id)} — ${kind} (${oneLine(r.file)})`));
  const reasons = mergedReasons(log);
  const pending = (Array.isArray(last.pending) ? last.pending : []).filter((id) => typeof id === "string");
  const pendingRows = pending.map((id) => `- ${label(id)}${mark(id)} — not proved: ${oneLine(reasons.get(id) ?? "no reason recorded")}`);
  const why = isObject(last.unprovenWhy) ? last.unprovenWhy : {};
  const unprovenRows = (Array.isArray(last.unproven) ? last.unproven : []).filter((id) => typeof id === "string")
    .map((id) => `- ${label(id)}${mark(id)} — unproven: ${oneLine(typeof why[id] === "string" && why[id] ? why[id] : "no valid evidence")}`);
  return [
    "## Manual checks",
    "",
    "Rows as recorded when the last manual-verify step ended. The kind comes from the evidence file name; the router never reads the content. Only browser, test, command or script evidence proves a browser row.",
    "",
    `Proved: ${provedRows.length}`,
    ...(provedRows.length ? ["", ...provedRows] : []),
    "",
    `Not proved: ${pendingRows.length}`,
    ...(pendingRows.length ? ["", ...pendingRows] : []),
    "",
    ...(unprovenRows.length ? [`Unproven: ${unprovenRows.length}`, "", ...unprovenRows, ""] : []),
  ];
}

function reviewLines(log) {
  return reviewFindings(log, (e, r) => {
    const confirm = e.template === `${e.step}-confirm` ? " (confirmation)" : "";
    const open = Number.isInteger(r.openCritical) && Number.isInteger(r.openWarnings)
      ? `; ${r.openCritical} critical, ${r.openWarnings} warnings open`
      : "";
    return { confirm, open };
  });
}

export function reportSections(log, fullLog, oneLine) {
  return [
    ...reviewLines(log),
    ...manualCheckLines(log, oneLine),
    ...complexityLines(fullLog),
    ...lessonLines(log, oneLine),
  ];
}

function cleanLessonCandidates(raw, policy) {
  if (!Array.isArray(raw)) return [];
  const { maxCandidates, maxChars } = lessonLimits(policy);
  const seen = new Set();
  const clean = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const text = cleanReportNote(item, maxChars);
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    clean.push(text);
    if (clean.length === maxCandidates) break;
  }
  return clean;
}

export function stepSignals(raw, policy, step) {
  const clean = {};
  if (step === "impl-review") {
    const candidates = cleanLessonCandidates(raw.lessonCandidates, policy);
    if (candidates.length) clean.lessonCandidates = candidates;
  }
  return clean;
}

// The review counts kept in the log entry: the verdict and the measured header counts, plus the open pair for a review
// with Decision lines. Later reads (status, the report) use this copy, so a later edit of the review file changes nothing.
function reviewRecord(read, policy) {
  const rec = { verdict: read.verdict, critical: read.critical, warnings: read.warnings };
  const open = openCounts(read, policy);
  if (open.aware) { rec.openCritical = open.openCritical; rec.openWarnings = open.openWarnings; }
  return rec;
}

const REVIEW_VERDICTS = {
  "plan-review": new Set(["SOUND", "REVISE", "RETHINK"]),
  "impl-review": new Set(["APPROVED", "NEEDS ATTENTION", "REJECTED"]),
};

function reviewProblem(step, file, read, attempt) {
  const rel = path.relative(ROOT, file);
  const expected = `Expected ${joinWords([...REVIEW_VERDICTS[step]])}.`;
  if (!read.exists) return `Missing review artifact ${rel}. ${expected}`;
  if (read.error) return `Cannot read review artifact ${rel}: ${read.error}. ${expected}`;
  if (read.verdict === null) return `Missing review verdict in ${rel}. ${expected}`;
  if (!REVIEW_VERDICTS[step].has(read.verdict)) {
    return `Unknown review verdict ${JSON.stringify(read.verdict)} in ${rel}. ${expected}`;
  }
  if (attempt) {
    const timeKey = step === "plan-review" ? "planReview" : "implReview";
    // A rollback restores the dispatch timestamp, with possible sub-millisecond rounding by the filesystem.
    const unchanged = Math.round(read.mtime) === Math.round(attempt.before?.mtimes?.[timeKey]);
    if (unchanged || read.mtime <= attempt.startedAt) {
      return `Stale review artifact ${rel} for step ${attempt.n} (${step}). Save a fresh review.`;
    }
  }
  return null;
}

export function verifyStep(last, p, ran, result, policy) {
  const plan = readPlan(p.plan);
  let verified;
  switch (last.step) {
    // A plan verifies only with a pending Automated row: zero readable rows would read as finished work and skip implement.
    case "plan": verified = plan.mtime > last.startedAt && (CODE_REPLANS.includes(last.template) ? verifyCodeReplan(last, plan) : plan.autoPending > 0); break;
    case "plan-review":
    case "impl-review": {
      const file = last.step === "plan-review" ? p.planReview : p.implReview;
      const read = readReview(file);
      const problem = reviewProblem(last.step, file, read, last);
      verified = problem === null;
      if (verified) last.review = reviewRecord(read, policy);
      else last.invalid = problem;
      break;
    }
    case "research": {
      const file = preplanFile(p, policy, last);
      verified = file !== null && mtime(file) > last.startedAt && frontmatterField(file, "status") !== null;
      break;
    }
    case "frame": {
      // The Confidence label is never read: its section lists all three labels as bullets.
      const file = preplanFile(p, policy, last);
      verified = file !== null && mtime(file) > last.startedAt && /^## Reframed/m.test(readText(file));
      break;
    }
    case "domain-brief": {
      // The file comes from the entry's template, so the two domain templates verify against different files.
      const file = preplanFile(p, policy, last);
      verified = file !== null && mtime(file) > last.startedAt && frontmatterField(file, "type") === "refactor-plan";
      break;
    }
    case "score": {
      // The file must be newer than the step start and pass the shape checks. The evidence is never judged.
      const read = readComplexity(p, policy);
      verified = read.ok && mtime(p.complexity) > last.startedAt;
      if (read.ok && verified) last.score = read.data;
      if (!read.ok && read.exists) last.invalid = read.error;
      break;
    }
    case "implement": verified = verifyImplement(last, plan, result, p, policy); break;
    case "manual-verify": verified = verifyManual(last, ran, plan, result, p, policy); break;
    default: verified = true; // fix: trust status, the next impl-review checks the code
  }
  return { verified, failedReview: Object.hasOwn(REVIEW_VERDICTS, last.step) && last.invalid ? last : null };
}

// Only authoritative legacy failures reach this comparison, after verdict and timestamp validation.
function legacyReviewProblem(file, attempt, policy) {
  const timeout = policy.isolation?.gitTimeoutMs;
  const rel = path.relative(ROOT, file);
  const ref = attempt.kept ?? attempt.rolledBack;
  try {
    let commit = attempt.startSha;
    if (attempt.kept) {
      if (!ref.startsWith("refs/orchestrate/")) throw new Error("invalid snapshot ref");
      const result = runGit(["rev-parse", "--verify", `${ref}^{commit}`], { timeout });
      if (result.status !== 0) throw new Error(`cannot read snapshot: ${gitMessage(result)}`);
      commit = result.stdout.trim();
    }
    const same = timedFile(file, (fd) => matchesCheckout(file, fs.readFileSync(fd), commit, timeout));
    if (same === false) return null;
    return `Unproved review freshness in ${rel} for step ${attempt.n} (${attempt.step}): the review matches the checkout for ${ref} or is absent. Save a fresh review with corrected contents.`;
  } catch (error) {
    return `Unproved review freshness in ${rel} for step ${attempt.n} (${attempt.step}) at ${ref}: ${error.message}. Fix the cause and retry.`;
  }
}

// The open findings of an aware review are over the line when one is critical or the open warnings exceed the shared
// tolerance (review.reviseToleranceWarnings, for both reviews).
function openOverTolerance(oc, policy) {
  return oc.openCritical > 0 || oc.openWarnings > policy.review.reviseToleranceWarnings;
}

// review.confirmRounds[<level>], read tolerantly: a value that is not a non-negative integer reads as the shipped default
// (0, off). It caps the confirmation reviews of each kind per run.
function confirmRounds(policy, level) {
  const v = policy?.review?.confirmRounds?.[level];
  return Number.isInteger(v) && v >= 0 ? v : 0;
}

// The confirmation round: an extra review of the same kind (same step name, so freshness and the tier policy of the review
// apply; only the template differs) after an aware review that applied fixes and left nothing open. The caller has checked
// the verdict, `applied` and the open counts. The count is every executed entry with the confirm template, failed ones
// included, so N is a hard cap and a confirmation that applied fixes again schedules the next one only below it.
function confirmNext(kind, label, log, policy, level, oc) {
  const cap = confirmRounds(policy, level);
  const template = `${kind}-review-confirm`;
  const ran = log.filter((e) => e.template === template).length;
  if (ran >= cap) return null;
  return {
    step: `${kind}-review`,
    template,
    bump: 0,
    reason: `${label} applied ${oc.applied} fix(es) and left nothing open: confirmation round ${ran + 1} of ${cap}: self-applied fixes unchecked`,
  };
}

// "A, B or C" for the Decision words a halt text offers.
function joinWords(words) {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]}`;
}

// The halt of an aware review that left open findings: what is open, then the way back in (set the Decision lines or triage
// with the review skill), plus the findings the header counts without a block, plus, in an isolated run, the commit rule
// (the next failed step rolls back to its startSha and would restore the open lines).
function openFindingsHalt(label, skillName, file, oc, policy, meta) {
  const rel = path.relative(ROOT, file);
  const ids = oc.ids.length ? ` (${oc.ids.join(", ")})` : "";
  let text = `${label} left ${oc.openCritical} open critical and ${oc.openWarnings} open warnings${ids}. Needs a human.`;
  if (oc.unparsed > 0) {
    text += ` Plus ${oc.unparsed} counted in the Findings header with no ### F<n> block: add a block with a Decision line for each, or lower the header count.`;
  }
  const words = joinWords([...openFindingsConfig(policy).closed]);
  text += ` Set each finding's Decision in ${rel} (${words}) or triage with /${skillName} ${rel}, then run ${pluginIdentity().command("10x-orchestrate")} ${meta.id} again.`;
  if (meta.isolated === true) text += " Commit the edit in the run worktree first: a failed step rolls back uncommitted edits.";
  return { halt: text };
}

// An invalid intake remains authoritative until a later review, a new plan or code state, or a fresh valid artifact.
function reviewRecovery(step, file, read, log, sourceAt, ctx) {
  const i = lastIdx(log, [step], false);
  const attempt = log[i];
  if (i <= sourceAt || attempt?.ok !== false || attempt.verified !== false) return null;
  let problem = attempt === ctx.justFailedReview ? attempt.invalid : reviewProblem(step, file, read, attempt);
  if (problem === null && !Object.hasOwn(attempt, "timestamps") && (attempt.rolledBack || attempt.kept)) {
    problem = ctx.legacyReviewCheck?.(file, attempt) ?? null;
  }
  if (problem === null) return { recovered: true };
  const reason = attempt.invalid && problem !== attempt.invalid ? `${attempt.invalid} Current artifact: ${problem}` : problem;
  return {
    problem: reason,
    confirmation: attempt.template === `${step}-confirm`,
  };
}

function implReviewNext(log, plan, policy, reviewFailure) {
  const struggled = log.some((e) => e.step === "fix" || (e.step === "implement" && !e.ok && !e.fallback));
  return {
    step: "impl-review",
    ...reviewWarning(log, plan, policy),
    bump: struggled ? policy.escalation.hardChangeReviewerBump : 0,
    reason: reviewFailure ?? (struggled ? "implementation needed retries or fixes" : "implementation complete"),
    ...(reviewFailure ? { reviewFailure } : {}),
  };
}

export const LEGACY_REPLAN_HALT_PREFIX = "The re-plan after";

export function replanRecoveryProblem(last, plan, previousOutcome) {
  const legacyEdit = !Object.hasOwn(last, "planBaseline") && Number.isFinite(last.finishedAt) &&
    previousOutcome?.action === "halt" && typeof previousOutcome.reason === "string" &&
    previousOutcome.reason.startsWith(LEGACY_REPLAN_HALT_PREFIX) && plan.mtime > last.finishedAt;
  if (!last.replanAck && !legacyEdit) return "The re-plan failed.";
  if (!plan.exists) return "plan.md is missing.";
  if (plan.fingerprint === last.planBaseline) return "plan.md content is unchanged.";
  if (!plan.hasProgress) return "plan.md has no ## Progress section.";
  if (plan.autoPending <= 0) return "plan.md has no pending Automated rows.";
  if (verifyCodeReplan(last, plan)) return null;
  const checked = new Set(plan.phaseList.flatMap((phase) => phase.auto.filter((row) => row.done).map((row) => row.id)));
  const missing = last.before.done.filter((id) => !checked.has(id));
  return `plan.md is missing previously checked Automated row IDs: ${missing.join(", ")}.`;
}

export function decide(p, fullLog, policy, meta, ctx) {
  if (meta.isolated === true) ctx.legacyReviewCheck = (file, attempt) => legacyReviewProblem(file, attempt, policy);
  const E = policy.escalation;
  const L = policy.limits;
  const log = executed(fullLog);
  const plan = readPlan(p.plan);
  let pr = readReview(p.planReview);
  const ir = readReview(p.implReview);
  const count = (step) => log.filter((e) => e.step === step).length;

  if (!fs.existsSync(path.join(p.change, "change.md"))) {
    return { halt: `No change folder. Run /10x-new ${meta.id} first.` };
  }

  // A review can also have edited Progress. Resolve outstanding failures before scheduling from those edits.
  const lp = lastIdx(log, ["plan"]);
  const lcode = lastIdx(log, ["implement", "fix"]);
  const planRecovery = reviewRecovery("plan-review", p.planReview, pr, log, lp, ctx);
  const implRecovery = reviewRecovery("impl-review", p.implReview, ir, log, lcode, ctx);
  if (planRecovery?.confirmation) return { halt: planRecovery.problem };
  if (implRecovery?.confirmation) return { halt: implRecovery.problem };
  if (planRecovery?.problem) {
    return { step: "plan-review", bump: 0, reason: planRecovery.problem, reviewFailure: planRecovery.problem };
  }
  if (implRecovery?.problem) return implReviewNext(log, plan, policy, implRecovery.problem);

  // A failed first plan that left no pending Automated row is asked for again, so a non-isolated run (no rollback of
  // plan.md) never reads its empty Progress as finished work. A plan supplied at init has no plan entry and routes as before.
  const codeRan = log.some((e) => e.step === "implement" || e.step === "fix");
  const lastPlan = [...log].reverse().find((e) => e.step === "plan");
  const planRetry = lp < 0 && lastPlan?.template === "plan" && !lastPlan.ok && !lastPlan.verified &&
    plan.autoPending === 0 && !codeRan;
  if (!plan.exists || !plan.hasProgress || planRetry) {
    const pre = preplanNext(p, fullLog, policy, meta, ctx);
    if (pre) return pre;
    const score = scoreNext(p, fullLog, policy, meta, ctx);
    if (score) return score;
    const { kind, keyword } = goalClass(meta.goal, policy);
    const B = policy.complexity.firstPlan?.bump ?? {};
    return {
      step: "plan",
      template: "plan",
      bump: kind === "hard" ? B.hard : B.plain,
      bumpWhy: `goal class ${kind}`,
      reason: `${!plan.exists ? "no plan yet" : !plan.hasProgress ? "plan.md has no ## Progress" : `plan.md has no pending Automated Progress row (read ${plan.rows} rows)`} (goal: ${kind}${keyword ? `, "${keyword}"` : ""})`,
    };
  }

  const workStarted = codeRan || plan.autoDone > 0;

  // Plan review is fresh if it ran after the last successful plan step.
  const lpr = lastIdx(log, ["plan-review"]);
  const prFresh = planRecovery?.recovered || (lp >= 0 || lpr >= 0
    ? pr.exists && lpr > lp
    : pr.exists && (plan.autoDone > 0 || pr.mtime >= plan.mtime));
  if (!prFresh) {
    // A plan-review skip written after the last successful plan step counts as handled.
    // It holds while the level can still skip, and for good once implement or fix has run.
    const skipAt = fullLog.map((e, i) => (e.skipped && e.step === "plan-review" ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
    const planAt = fullLog.map((e, i) => (!e.skipped && e.step === "plan" && e.ok ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
    const skippable = (policy.rigor.skipPlanReviewAt ?? []).includes(ctx.level);
    if (skipAt > planAt && (skippable || codeRan)) {
      pr = { exists: false, verdict: null, critical: 0, warnings: 0, mtime: 0 }; // absent after a skip
    } else {
      const source = ctx.risk?.source ?? "unavailable";
      const planPathCount = ctx.risk?.planPaths ?? 0;
      const unclassified = ctx.risk?.unclassified?.length ?? 0;
      const measured = riskMeasured(ctx.risk);
      if (skippable && !codeRan && plan.autoDone === 0 && measured) {
        return {
          skip: {
            step: "plan-review",
            reason: `rigor ${ctx.level}: plan-review skipped (churn ${source}, ${planPathCount} plan paths, none hot)`,
            risk: { source, planPaths: planPathCount },
          },
        };
      }
      const why = skippable && !measured ? `plan changed since last review; risk not measured (${source}, ${planPathCount} plan paths${unclassified ? `, ${unclassified} unclassified` : ""})` : "plan changed since last review";
      return { step: "plan-review", bump: 0, reason: why };
    }
  } else {
    const problem = reviewProblem("plan-review", p.planReview, pr);
    if (problem) return { halt: problem };
  }

  // A REVISE with Decision lines routes on its open findings: nothing open (within the tolerance) goes on, anything else
  // halts, or re-plans under onOpen "retry". A review without Decision lines keeps the measured header counts. RETHINK
  // never reads the open counts.
  const prOpen = openCounts(pr, policy);
  const prAware = prOpen.aware && pr.verdict === "REVISE";
  const needsReplan =
    pr.verdict === "RETHINK" ||
    (pr.verdict === "REVISE" && (prAware
      ? openOverTolerance(prOpen, policy)
      : pr.critical > 0 || pr.warnings > policy.review.reviseToleranceWarnings));
  if (needsReplan && !workStarted) {
    if (prAware) {
      if (openFindingsConfig(policy).onOpen !== "retry") {
        return openFindingsHalt("Plan review REVISE", "10x-plan-review", p.planReview, prOpen, policy, meta);
      }
      return replanNext(log, pr, policy, ctx.level, prOpen);
    }
    return replanNext(log, pr, policy, ctx.level);
  }
  // Nothing open after a REVISE that applied fixes: with review.confirmRounds above 0, a confirmation review first.
  if (prAware && !workStarted && prOpen.applied > 0 && prOpen.openCritical === 0 && prOpen.openWarnings === 0) {
    const confirm = confirmNext("plan", `plan review ${pr.verdict}`, log, policy, ctx.level, prOpen);
    if (confirm) return confirm;
  }

  const reopen = retryRows(log, plan, policy);
  if (plan.autoPending > 0 || reopen.length) {
    if (needsReplan) {
      return { halt: `Plan review ${pr.verdict} blocks remaining implementation work after implementation started. Needs a human.` };
    }
    const replan = codeReplanNext("failure", log, policy, ctx);
    if (replan) return replan;
    let bump = 0;
    const why = [`${plan.autoPending} automated rows pending`];
    if (pr.warnings >= E.noisyPlanReviewWarnings) { bump += E.noisyPlanReviewBump; why.push(`plan review had ${pr.warnings} warnings`); }
    if (pr.verdict === "SOUND" && pr.critical === 0 && pr.warnings === 0 && trailingFailures(log, "implement") === 0) {
      bump -= E.cleanReviewDrop; why.push("clean plan review");
    }
    if (reopen.length) return retryNext(plan, reopen, policy, { bump, why });
    return executorNext(plan, log, policy, ctx, { bump, why }, p.plan) ?? { step: "implement", bump, reason: why.join(", ") };
  }

  // All automated rows done. Review is stale if code moved after the last review.
  const lir = lastIdx(log, ["impl-review"]);
  const irFresh = implRecovery?.recovered || (lir >= 0 || lcode >= 0
    ? ir.exists && lir > lcode
    : ir.exists && ir.mtime >= plan.mtime);
  if (!irFresh) {
    const verify = manualVerifyNext(plan, log, policy, ctx, meta);
    if (verify) return verify;
    return implReviewNext(log, plan, policy);
  }

  const problem = reviewProblem("impl-review", p.implReview, ir);
  if (problem) return { halt: problem };

  // A NEEDS ATTENTION with Decision lines routes on its open findings: nothing open (within the tolerance) is done, anything
  // else halts, or runs fix under onOpen "retry". review.fixOnNeedsAttention applies only to a review without Decision
  // lines. REJECTED never reads the open counts.
  const irOpen = openCounts(ir, policy);
  const irAware = irOpen.aware && ir.verdict === "NEEDS ATTENTION";
  const irOver = irAware && openOverTolerance(irOpen, policy);
  const retryOpen = openFindingsConfig(policy).onOpen === "retry";
  if (irOver && !retryOpen) {
    return openFindingsHalt("Implementation review NEEDS ATTENTION", "10x-impl-review", p.implReview, irOpen, policy, meta);
  }
  const needsFix =
    ir.verdict === "REJECTED" ||
    (ir.verdict === "NEEDS ATTENTION" && (irAware ? irOver : ir.critical > 0 || policy.review.fixOnNeedsAttention));
  if (needsFix) {
    const replan = ir.verdict === "REJECTED" ? codeReplanNext("rejected", log, policy, ctx, { fixes: count("fix") }) : null;
    if (replan) return replan;
    const loops = count("fix") + log.filter((e) => e.template === "plan-rejected").length;
    if (loops >= L.maxFixLoops) return { halt: `Implementation still ${ir.verdict} after ${loops} fix loops. Needs a human.` };
    const lastCode = [...log].reverse().find((e) => e.step === "implement" || e.step === "fix");
    return {
      step: "fix",
      template: "fix",
      verdict: ir.verdict,
      floorTier: lastCode ? lastCode.tier : undefined,
      bump: ir.verdict === "REJECTED" ? E.rejectedBump : 0,
      reason: `impl review ${ir.verdict} (${ir.critical} critical, ${ir.warnings} warnings)${irAware ? `; open ${irOpen.openCritical} critical, ${irOpen.openWarnings} warnings` : ""}`,
    };
  }

  // Nothing open after a NEEDS ATTENTION that applied fixes: with review.confirmRounds above 0, a confirmation review first.
  if (irAware && irOpen.applied > 0 && irOpen.openCritical === 0 && irOpen.openWarnings === 0) {
    const confirm = confirmNext("impl", `impl review ${ir.verdict}`, log, policy, ctx.level, irOpen);
    if (confirm) return confirm;
  }

  return {
    done: true,
    reason: `impl review ${ir.verdict}`,
    manualPending: plan.manualPending,
    ...doneNotes({
      uncommittedTicks: unprovenTicks(log, plan, policy),
      manualUnproven: manualUnprovenIds(log, plan),
      manualUnprovenWhy: manualUnprovenWhyRows(log, plan),
      manualNotProved: manualNotProvedRows(log, plan),
    }),
  };
}
