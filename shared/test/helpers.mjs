// Shared test helpers: scratch projects, the router CLI, run.jsonl fixtures and a hermetic git environment.
// Plain node: built-ins only. Spawns of `run` and `git` time out after SPAWN_TIMEOUT_MS.
import fs from "node:fs";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { removeTree } from "../scripts/remove-tree.mjs";

export const SPAWN_TIMEOUT_MS = 120000;

// A spawn that timed out, could not start or was killed by a signal fails the calling test with the command in the message.
function throwOnSpawnError(res, label, timeout) {
  if (res.error) {
    if (res.error.code === "ETIMEDOUT") throw new Error(`${label} timed out after ${timeout} ms`);
    throw new Error(`${label} could not run: ${res.error.message}`);
  }
  if (res.signal) throw new Error(`${label} was killed by ${res.signal}`);
}

const created = [];
// Tries every scratch folder, then throws one AggregateError that names each folder it could not remove.
export function cleanupAll() {
  const failures = [];
  for (const dir of created.splice(0)) {
    try {
      removeTree(dir);
    } catch (err) {
      failures.push({ dir, err });
    }
  }
  if (failures.length > 0) {
    const list = failures.map((f) => `${f.dir} (${f.err.message})`).join("; ");
    throw new AggregateError(failures.map((f) => f.err), `cleanupAll could not remove ${failures.length} scratch folder(s): ${list}`);
  }
}

export const ROUTE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../scripts/route.mjs");

// The shipped rule folders of ADR-023, read here without the router code.
const RULE_DIRS = {
  "10x": path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../skills/10x-pipeline/rules"),
  openspec: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../skills/openspec-pipeline/rules"),
};
const readRule = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim() : "");

// What the router appends after a step template and the advisor rules (ADR-023), for the shipped rule files and no
// chain defaults: the given suffix, then the always-true step file, the chain file (both with {id} filled) and top.md.
export function ruleTail(suffix, { chain = "10x", step = "", id = "demo" } = {}) {
  const dir = RULE_DIRS[chain];
  const fill = (text) => text.replaceAll("{id}", id);
  return [
    suffix.trim(),
    step ? fill(readRule(path.join(dir, "steps", `${step}.md`))) : "",
    fill(readRule(path.join(dir, "chain.md"))),
    readRule(path.join(RULE_DIRS["10x"], "top.md")),
  ].filter(Boolean).join("\n\n");
}

// Builds a scratch project under the real path of the temp dir.
// `nest` puts the project root in a subdirectory of `base` (the future git root).
export function makeProject({ id = "demo", plan = null, policy = null, change = true, nest = null } = {}) {
  const base = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "as-"));
  created.push(base);
  const root = nest ? path.join(base, nest) : base;
  const changeDir = path.join(root, "context/changes", id);
  fs.mkdirSync(changeDir, { recursive: true });
  if (change) fs.writeFileSync(path.join(changeDir, "change.md"), `---\nchange_id: ${id}\nstatus: planned\n---\n`);
  const project = {
    id,
    base,
    root,
    changeDir,
    agentDir: path.join(changeDir, "agent-smith"),
    planFile: path.join(changeDir, "plan.md"),
  };
  if (plan !== null) writePlan(project, plan);
  writeOverride(project, policy ?? {});
  return project;
}

// Writes the project override file, context/foundation/agent-smith-policy.json. It merges in `score.minRigor: null`
// unless the policy has its own `score` key, so the score step stays off and existing tests keep `plan` as the first
// step whatever the shipped default is. Shallow merge only: a test-provided `score` block wins whole. A test that
// wants the scorer opts in with `policy: { score: { minRigor: "standard" } }`.
// It also merges in `isolation.require: false` unless the policy has its own `isolation` key, so scratch projects
// outside a linked worktree run as before; a test that wants the gate gives its own `isolation` block.
// It also merges in `claudeCapture.require: false` unless the policy has its own `claudeCapture` key, so `init` on a
// Claude host without a usable capture source still runs; a test that wants the gate gives its own `claudeCapture` block.
// It also merges in `manualVerify.minRigor: null` unless the policy has its own `manualVerify` key, so the
// manual-verify step stays off and existing tests keep their paths; a test that wants the step opts in with
// `policy: { manualVerify: { minRigor: "lean" } }`.
export function writeOverride(project, policy = {}) {
  const file = path.join(project.root, "context/foundation/agent-smith-policy.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let value = Object.hasOwn(policy, "score") ? policy : { ...policy, score: { minRigor: null } };
  if (!Object.hasOwn(value, "isolation")) value = { ...value, isolation: { require: false } };
  if (!Object.hasOwn(value, "claudeCapture")) value = { ...value, claudeCapture: { require: false } };
  if (!Object.hasOwn(value, "manualVerify")) value = { ...value, manualVerify: { minRigor: null } };
  fs.writeFileSync(file, JSON.stringify(value));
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

// Strip inherited Git controls before callers add their fixture-owned overrides.
export function cleanEnv() {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
}

// Runs route.mjs in the project root. Returns { status, json, stdout, stderr }.
export function run(project, args, { env = {}, timeout = SPAWN_TIMEOUT_MS, script = ROUTE } = {}) {
  const res = spawnSync(process.execPath, [script, ...args], {
    cwd: project.root,
    encoding: "utf8",
    env: { ...cleanEnv(), ...env },
    timeout,
  });
  throwOnSpawnError(res, `route.mjs ${args.join(" ")}`, timeout);
  let json = null;
  try { json = JSON.parse(res.stdout); } catch { /* leave null */ }
  return { status: res.status, json, stdout: res.stdout, stderr: res.stderr };
}

export function init(project, goal, extra = []) {
  return run(project, ["init", project.id, "--goal", goal, ...extra]);
}

export function next(project) {
  return run(project, ["next", project.id]);
}

export function writeResult(project, result) {
  fs.mkdirSync(project.agentDir, { recursive: true });
  fs.writeFileSync(path.join(project.agentDir, "last-result.json"), JSON.stringify(result));
}

export function readLogEntries(project) {
  const file = path.join(project.agentDir, "run.jsonl");
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

// A step dispatched by the previous revision accepts its orchestrator's sanitized result envelope.
export function preUpgradeDispatch(project) {
  const rows = readLogEntries(project);
  const pending = rows.filter(row => !row.skipped).at(-1);
  assert.ok(pending && !pending.result && Object.hasOwn(pending, "pendingCapture"));
  delete pending.pendingCapture;
  writeLog(project, rows);
}

export function readMetaFile(project) {
  return JSON.parse(fs.readFileSync(path.join(project.agentDir, "meta.json"), "utf8"));
}

export function writeMetaFile(project, value) {
  fs.mkdirSync(project.agentDir, { recursive: true });
  fs.writeFileSync(path.join(project.agentDir, "meta.json"), typeof value === "string" ? value : JSON.stringify(value));
}

export function readReportFile(project) {
  return fs.readFileSync(path.join(project.agentDir, "report.md"), "utf8");
}

// The one place that owns run.jsonl fixtures. Scratch projects only: AGENTS.md forbids hand edits of real runs.
// An executed entry in the router's schema. `over` replaces any field.
export function entry(n, step, over = {}) {
  return {
    n,
    step,
    template: step,
    skill: null,
    tier: 3,
    model: "sonnet",
    effort: "high",
    reason: "fixture",
    tierWhy: "fixture",
    simple: false,
    startedAt: 1000 + n,
    before: { autoDone: 0 },
    result: { status: "done", note: "fixture" },
    verified: true,
    ok: true,
    finishedAt: 2000 + n,
    ...over,
  };
}

// A skip entry in the router's schema (no n, template, ok or result).
export function skipEntry(step, afterN, over = {}) {
  return { skipped: true, step, reason: "fixture skip", rigor: "lean", afterN, at: 1500 + afterN, ...over };
}

export function writeLog(project, entries) {
  fs.mkdirSync(project.agentDir, { recursive: true });
  fs.writeFileSync(path.join(project.agentDir, "run.jsonl"), entries.map((e) => JSON.stringify(e)).join("\n") + "\n");
}

// Seed an initialized run. Use writeLog alone to replace entries or model a missing metadata file.
export function seedRun(project, entries, meta = {}) {
  writeMetaFile(project, { id: project.id, goal: "", host: "claude", providerMode: "claude", ...meta });
  writeLog(project, entries);
}

// ---- git -------------------------------------------------------------------

export function gitAvailable() {
  const res = spawnSync("git", ["--version"], { encoding: "utf8", timeout: SPAWN_TIMEOUT_MS });
  if (process.env.CI) {
    throwOnSpawnError(res, "git --version", SPAWN_TIMEOUT_MS);
    if (res.status !== 0) throw new Error(`git --version exited ${res.status}`);
  }
  return !res.error && !res.signal && res.status === 0;
}

// Hermetic environment: no global or system config, no hooks from elsewhere, fixed identity,
// discovery stops at the scratch parent. HOME points to the scratch dir for git older than 2.32.
export function gitEnv(project) {
  return {
    ...cleanEnv(),
    HOME: project.base,
    GIT_CONFIG_GLOBAL: os.devNull,
    GIT_CONFIG_SYSTEM: os.devNull,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CEILING_DIRECTORIES: path.dirname(project.base),
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.com",
  };
}

// Runs git in project.base. `date` (ISO string) sets both author and committer date.
export function git(project, args, { date = null, timeout = SPAWN_TIMEOUT_MS } = {}) {
  const env = gitEnv(project);
  if (date) { env.GIT_AUTHOR_DATE = date; env.GIT_COMMITTER_DATE = date; }
  const res = spawnSync("git", ["-c", "commit.gpgsign=false", "-c", "init.defaultBranch=main", ...args], {
    cwd: project.base,
    encoding: "utf8",
    env,
    timeout,
  });
  throwOnSpawnError(res, `git ${args.join(" ")}`, timeout);
  if (res.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${res.stderr}`);
  return res.stdout.trim();
}

export function gitInit(project) {
  git(project, ["init", "-q"]);
}

// Writes `files` (relative to project.base) and commits them as one commit.
export function commitFiles(project, files, { date = null, message = "change" } = {}) {
  for (const f of files) {
    const abs = path.join(project.base, f);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.appendFileSync(abs, `${message}\n`);
  }
  git(project, ["add", "--", ...files]);
  git(project, ["commit", "-q", "--allow-empty", "-m", message], { date });
}
