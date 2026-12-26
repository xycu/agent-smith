import { stampAhead } from "../../../shared/test/ahead.mjs";
import fs from "node:fs";
import path from "node:path";
import { scratch, writeOverride } from "../../../shared/test/helpers.mjs";

export { init } from "../../../shared/test/helpers.mjs";
export const id = "10x";
export const firstStep = "plan";
export const firstSkill = "10x-plan";
export const liveRoot = "context/changes";
export const policyPath = "context/foundation/orchestrate-policy.json";
export const archiveRoot = "context/archive";
export const archiveStep = "archive";
export const skill = "10x-orchestrate";

// Builds a scratch project under the real path of the temp dir.
// `nest` puts the project root in a subdirectory of `base` (the future git root).
export function makeProject({ id = "demo", plan = null, policy = null, change = true, nest = null } = {}) {
  const { base, root } = scratch({ id, nest });
  const changeDir = path.join(root, liveRoot, id);
  fs.mkdirSync(changeDir, { recursive: true });
  if (change) fs.writeFileSync(path.join(changeDir, "change.md"), `---\nchange_id: ${id}\nstatus: planned\n---\n`);
  const project = {
    id,
    base,
    root,
    policyFile: policyPath,
    changeDir,
    defaults: { score: { minRigor: null }, manualVerify: { minRigor: null } },
    agentDir: path.join(changeDir, "orchestrate"),
    planFile: path.join(changeDir, "plan.md"),
  };
  if (plan !== null) writePlan(project, plan);
  writeOverride(project, policy ?? {});
  return project;
}

export function writePlan(project, text) {
  fs.writeFileSync(project.planFile, text);
}

// A plan with `phases` phases. `files` is a list of lines placed after each phase header,
// for example "**File**: `a.js`". `pending` rows per phase stay open, the rest are checked.
export function planText({ phases = 1, rowsPerPhase = 1, done = 0, files = [] } = {}) {
  const blocks = [];
  const progress = [];
  let row = 0;
  for (let n = 1; n <= phases; n++) {
    blocks.push(`## Phase ${n}: Part ${n}\n\n${files.join("\n\n")}\n`);
    progress.push(`### Phase ${n}: Part ${n}\n\n#### Automated\n`);
    for (let r = 1; r <= rowsPerPhase; r++) {
      row++;
      progress.push(`- [${row <= done ? "x" : " "}] ${n}.${r} Check ${row}`);
    }
    progress.push("\n#### Manual\n\n- [ ] " + n + ".9 Look at it\n");
  }
  return `# Plan\n\n${blocks.join("\n")}\n## Progress\n\n${progress.join("\n")}\n`;
}

export function writeReview(project, name, { verdict = "SOUND", findings = "0 critical, 0 warnings" } = {}) {
  const dir = path.join(project.changeDir, "reviews");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${name}.md`), `# Review\n\n- **Verdict**: ${verdict}\n- **Findings**: ${findings}\n`);
}

export function freshPlan(project, text) {
  writePlan(project, text);
  stampAhead(project.planFile);
}

export function freshReview(project, name, opts) {
  writeReview(project, name, opts);
  stampAhead(`${project.changeDir}/reviews/${name}.md`);
}

export const firstFile = "plan.md";
export const changeFile = "change.md";
export const secondStep = "plan-review";
export const codeStep = "implement";
export function writeFirstStep(project, rows = 1) {
  freshPlan(project, planText({ rowsPerPhase: rows }));
}
