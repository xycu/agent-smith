// The 10x side of the router. Stored runs of this chain omit meta.chain.
import fs from "node:fs";
import path from "node:path";
import { runStateDir } from "../../../shared/scripts/chains.mjs";
import { ROOT, out, archiveDirs, hostOf, isFailure, isObject, frontmatterField } from "../../../shared/scripts/state.mjs";
import { promptText } from "../../../shared/scripts/flow.mjs";
import { render } from "../../../shared/scripts/steps.mjs";
import { fileTimes } from "../../../shared/scripts/isolation.mjs";
import { readPlan, scoreConfig, planPaths } from "./state.mjs";
import { artifactFile, scoreSummary, scoreShift } from "./preplan.mjs";
import { beforeExtra, manualRows, doneNotes } from "./steps.mjs";
import { replanRecoveryProblem } from "./flow.mjs";
export { decide, verifyStep, reportSections, stepSignals } from "./flow.mjs";

export const advisorAliases = { "manual-verify-openai": "manual-verify", "manual-verify-headless": "manual-verify" };
export const archiveStep = "archive";
export const goalStep = "plan";
export const advisoryStep = "score";
export const identityFile = "change.md";
export const requiredCli = null;
export const placeholders = { archive: ["id"], "frame-authority": ["id"], "chain-10x": ["id"] };
export const ownsStep = step => !step.startsWith("os-");
export const guardPlainStatus = false;
export const commitSteps = ["implement", "fix", "impl-review", archiveStep];
export const delegates = ({ step, skill, template }) => step === "implement" || template === "research-with-map"
  || ["10x-frame", "10x-plan-review", "10x-impl-review"].includes(skill);
export const reportStep = e => e.step === "implement" && e.template !== e.step ? `implement (${e.template})` : e.step;
export const producedFiles = policy => ["plan.md", "plan-brief.md", scoreConfig(policy)?.file ?? "complexity.json"];

export function paths(change, dir, policy) {
  const score = policy ? scoreConfig(policy) : null;
  return {
    complexity: score ? path.join(change, score.file) : null,
    plan: path.join(change, "plan.md"),
    planReview: path.join(change, "reviews/plan-review.md"),
    implReview: path.join(change, "reviews/impl-review.md"),
  };
}

export function changeProblem(p, id, command) {
  if (command === "usage" || fs.existsSync(path.join(p.change, identityFile))) return null;
  return `No change folder. Run /10x-new ${id} first.`;
}

export const initProblem = changeProblem;

export function archivedInPlace(p, id) {
  return frontmatterField(path.join(p.change, identityFile), "status") === "archived"
    ? `Change ${id} is stamped archived but its folder was not moved. Nothing was written; finish or undo /10x-archive by hand.`
    : null;
}

export function policyProblem(policy, bad) {
  const count = policy.limits.maxPlanRevisions;
  return Number.isSafeInteger(count) && count >= 0 ? null : bad("limits.maxPlanRevisions", "a non-negative integer", count);
}

export function planSummary(p, { includePaths = false } = {}) {
  const file = p.plan ?? path.join(p.change, "plan.md");
  return includePaths ? { paths: planPaths(file) } : readPlan(file);
}

export function failedStepRecovery(p, lastRan, previousOutcome, meta) {
  if (lastRan?.template !== "plan-replan" || !isFailure(lastRan)) return null;
  const replanPlan = readPlan(p.plan, { fingerprint: true });
  const replanProblem = replanRecoveryProblem(lastRan, replanPlan, previousOutcome);
  // A first halt restores the failed step's partial edits. Compare future repairs with those bytes, before rollback.
  if (replanProblem && !lastRan.replanAck && !Object.hasOwn(lastRan, "planBaseline")) {
    lastRan.planBaseline = replanPlan.fingerprint;
  }
  return {
    plan: replanPlan,
    keep: !replanProblem,
    acknowledge(humanReason) {
      lastRan.replanAck = true;
      if (!replanProblem) return null;
      const checked = lastRan.before?.done;
      const keep = Array.isArray(checked) && checked.length ? ` (${checked.join(", ")})` : "";
      const commit = meta.isolated === true ? " Commit the repair before resuming so a later rollback preserves it." : "";
      const reason = `${replanProblem} Needs a human.${humanReason ? ` ${humanReason}.` : ""} ` +
        `Edit plan.md in the run worktree, keep the previously checked Automated rows${keep}, and leave at least one pending Automated row under ## Progress.` +
        `${commit} Rerun the pipeline or resume with init or next.`;
      return reason;
    },
  };
}

export function beforeStep(entry, p, policy, d, plan, meta) {
  const { template } = entry;
  entry.before = { autoDone: plan.autoDone, ...beforeExtra(policy, template, plan) };
  // Rollback restores these times. Review verification also uses them to detect an untouched artifact.
  if (meta.isolated === true || d.step === "plan-review" || d.step === "impl-review") entry.before.mtimes = fileTimes(p);
  if (d.verdict) entry.verdict = d.verdict; // the review verdict that caused this step
  if (d.step === "score") entry.advisory = true; // the score only advises: a failed attempt is neutral and uses no budget
  if (d.phase !== undefined) { entry.phase = d.phase; entry.lastPhase = d.lastPhase; }
  if (d.executor) entry.executor = d.executor;
  if (Array.isArray(d.retry)) entry.retry = d.retry;
  if (d.step === "manual-verify") {
    const copy = (rows) => rows.map(({ id: rid, text, done }) => ({ id: rid, text, done }));
    entry.browserEvidence = template === "manual-verify" ? "chrome" : "local";
    entry.before.manual = copy(manualRows(plan));
    entry.before.auto = copy(plan.phaseList.flatMap((ph) => ph.auto));
  }
}

export function finalTemplate(d, target, meta) {
  let template = d.template ?? d.step;
  if (d.step === "manual-verify" && meta.chrome !== false) {
    if (target.provider === "openai") template = "manual-verify-openai";
    else if (hostOf(meta) === "codex") template = "manual-verify-headless";
  }
  return template;
}

// The frame authority rule for the re-plan prompt, only when frame.md exists. render() is a single pass, so the
// change id is put into the rule here, before the rule is inserted as a variable.
function authorityLine(p, policy, template) {
  if (template !== "plan-revise") return "";
  const file = artifactFile(p, policy, "frame");
  if (file === null || !fs.existsSync(file)) return "";
  return "\n" + render(promptText(policy, "frame-authority"), { id: path.basename(p.change) }).trim();
}

export function promptVars(p, policy, template, d) {
  return {
    authority: authorityLine(p, policy, template),
    phase: d.phase === undefined ? "" : String(d.phase), lastPhase: d.lastPhase === undefined ? "" : String(d.lastPhase),
    retry: (d.retry ?? []).join(", "), uncommitted: (d.uncommitted ?? []).join(", "), failure: d.failure ?? "",
    unproven: (d.unproven ?? []).join(", ") || "none", browserRows: (d.browserRows ?? []).join(", ") || "none", evidence: d.evidenceNote ?? "",
  };
}

export function tierShift(d, policy, log, guards) {
  return scoreShift(d, policy, scoreSummary(log), guards);
}

export function timedFiles(p) {
  return { plan: p.plan, planReview: p.planReview, implReview: p.implReview };
}

export const reviewStep = key => ({ planReview: "plan-review", implReview: "impl-review" })[key];

const CREATED_RE = /^\d{4}-\d{2}-\d{2}$/;
// `created` as /10x-archive reads it: the first line of change.md that starts with "created:", second field split
// on blanks, unmodified. The archive folder name must equal the skill's DEST, so no quote stripping and no trimming.
function createdValue(file) {
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch { return null; }
  const line = text.split("\n").find((l) => l.startsWith("created:"));
  return line === undefined ? null : (line.split(/[ \t]+/)[1] ?? "");
}

export function archivePath(p, id) {
  const created = createdValue(path.join(p.change, identityFile));
  if (created === null || !CREATED_RE.test(created)) throw new Error(`change.md needs a line "created: YYYY-MM-DD" (found ${created === null ? "none" : JSON.stringify(created)}); /10x-archive builds the archive folder name from it.`);
  return `context/archive/${created}-${id}`;
}

export function archiveProblem(p, rel, destination) {
  if (fs.existsSync(path.join(ROOT, destination))) {
    return `Archive destination ${destination} already exists; a reused id on the same date needs a human.`;
  }
  return null;
}

// Read-only, files only, no git: did /10x-archive move this change and stamp it archived.
export function verifyArchive(id, flags, no, diagnostics, p) {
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
  const report = `${rel}/${path.basename(runStateDir(path.join(ROOT, rel)))}/report.md`;
  const archivedAt = frontmatterField(changeFile, "archived_at");
  out({
    archived: true,
    ...diagnostics,
    path: rel,
    archivedAt: archivedAt === "null" ? null : archivedAt,
    report: fs.existsSync(path.join(ROOT, report)) ? report : null,
  });
}

export function doneFields(d, p) {
  return { ...doneNotes(d), ...(p ? { changeStatus: frontmatterField(path.join(p.change, identityFile), "status") } : {}) };
}

export function statusFields(p, e) {
  if (!e || e.step !== "manual-verify") return {};
  return {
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
  };
}

export function archiveLines(id, o, oneLine) {
  const pending = Array.isArray(o.manualPending) ? o.manualPending : [];
  const notes = doneNotes(o);
  const unproven = notes.uncommittedTicks ?? [];
  const manualUnproven = notes.manualUnproven ?? [];
  const unprovenWhy = notes.manualUnprovenWhy ?? [];
  const notProved = notes.manualNotProved ?? [];
  const requested = `Archive: requested - runs after this report was written; see the commit "chore(archive): close ${id}"`;
  return [
    requested,
    ...(pending.length ? [`Manual checks pending: ${pending.length}`, ...pending.map((row) => `- ${oneLine(row)}`)] : []),
    ...(manualUnproven.length ? [`Manual checks unproven: ${manualUnproven.length}`, ...manualUnproven.map((row) => `- ${oneLine(row)}`)] : []),
    ...(unprovenWhy.length ? [`Manual checks unproven, reasons: ${unprovenWhy.length}`, ...unprovenWhy.map((row) => `- ${oneLine(row)}`)] : []),
    ...(notProved.length ? [`Manual checks not proved: ${notProved.length}`, ...notProved.map((row) => `- ${oneLine(row)}`)] : []),
    ...(unproven.length ? [`Ticked without a commit: ${unproven.length}`, ...unproven.map((row) => `- ${oneLine(row)}`)] : []),
  ];
}
