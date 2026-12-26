import fs from "node:fs";
import path from "node:path";
import { ROOT, out, archiveDirs, archiveRoot } from "../../../shared/scripts/state.mjs";
import { chainInfo, runStateDir } from "../../../shared/scripts/chains.mjs";
import { reviewFindings } from "../../../shared/scripts/flow.mjs";
import { fileTimes } from "../../../shared/scripts/isolation.mjs";
import { readOpenspec, missingChangeReason, openspecArchivePath, verifyOpenspecStep } from "./openspec.mjs";
export { decideOpenspec as decide } from "./openspec.mjs";

export const advisorAliases = {};
export const archiveStep = "os-archive";
export const goalStep = null;
export const advisoryStep = null;
export const identityFile = "tasks.md";
export const requiredCli = "openspec";
export const placeholders = { "os-archive": ["id"], "chain-openspec": ["id"] };
export const ownsStep = step => step.startsWith("os-");
export const guardPlainStatus = true;
export const commitSteps = ["os-apply", archiveStep];
export const delegates = () => false;
export const reportStep = e => e.step;
export const producedFiles = () => ["proposal.md", "design.md", "tasks.md", "verify.md", "complexity.json"];

export function paths(change, dir) {
  return {
    tasks: path.join(change, "tasks.md"),
    proposal: path.join(change, "proposal.md"),
    design: path.join(change, "design.md"),
    specs: path.join(change, "specs"),
    verify: path.join(dir, "verify.md"),
  };
}

export function changeProblem(p, id, command) {
  if (fs.existsSync(p.change)) return null;
  if (command === "status") return `No change folder openspec/changes/${id}.`;
  return missingChangeReason(id) + (command === "usage" ? "" : " Nothing was written.");
}

export function initProblem(p, id) {
  const missing = changeProblem(p, id);
  if (missing) return missing;
  const other = chainInfo();
  if (fs.existsSync(path.join(ROOT, other.liveRoot, id))) {
    return `${other.liveRoot}/${id}/ exists: a 10x change already uses the name ${id}. An OpenSpec run needs a name no 10x change uses. Nothing was written.`;
  }
  return null;
}

export const archivedInPlace = () => null;
export const policyProblem = () => null;
export const planSummary = () => ({ exists: false, hasProgress: false, phases: 0, rows: 0, paths: [] });
export const failedStepRecovery = () => null;
export const stepSignals = () => ({});
export const verifyStep = (last, p) => ({ verified: verifyOpenspecStep(last, p) });
export const finalTemplate = d => d.template ?? d.step;
export const promptVars = () => ({});
export const tierShift = () => ({ applies: false, shift: 0 });
export const timedFiles = p => ({ tasks: p.tasks, verify: p.verify });
export const reviewStep = () => null;
export const archivePath = (p, id) => openspecArchivePath(id);
export const doneFields = () => ({});
export const reportSections = log => reviewFindings(log);

export function beforeStep(entry, p, policy, d, plan, meta) {
  entry.before = { ticks: readOpenspec(p).tasks.complete };
  if (meta.isolated === true) entry.before.mtimes = fileTimes(p);
}

export function archiveProblem(p, rel, destination) {
  const tasks = readOpenspec(p).tasks;
  if (tasks.open > 0) {
    return `${rel}/tasks.md has ${tasks.open} open task row(s) of ${tasks.total}; an OpenSpec change is archived only with every task ticked. Needs a human.`;
  }
  if (fs.existsSync(path.join(ROOT, destination))) {
    return `Archive destination ${destination} already exists; openspec archive would refuse it (archive_target_exists). Needs a human.`;
  }
  return null;
}

// verify-archive for an OpenSpec run (ADR-013 D5): archived when an archive folder of the id exists under
// openspec/changes/archive/ and openspec/changes/<id>/ is gone. OpenSpec stamps no status, so none is read. A --path
// that misses lists the archive folders of the id that do exist (a run that crossed midnight gets another date).
export function verifyArchive(id, flags, no, diagnostics) {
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
  const report = `${rel}/${path.basename(runStateDir(path.join(ROOT, rel)))}/report.md`;
  out({
    archived: true,
    ...diagnostics,
    path: rel,
    report: fs.existsSync(path.join(ROOT, report)) ? report : null,
  });
}

export function statusFields(p, entry) {
  if (entry) return {};
  const os = readOpenspec(p);
  return { openspec: { planningComplete: os.planningComplete, tasks: { total: os.tasks.total, complete: os.tasks.complete } } };
}

export function archiveLines(id) {
  return [`Archive: requested - \`openspec archive ${id} --yes --json\` runs after this report was written; see the commit "chore(archive): close ${id}"`];
}
