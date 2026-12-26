// Shared test helpers: scratch projects, the router CLI, run.jsonl fixtures and a hermetic git environment.
// Plain node: built-ins only. Spawns of `run` and `git` time out after SPAWN_TIMEOUT_MS.
import fs from "node:fs";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { removeTree } from "../scripts/remove-tree.mjs";
import { pluginIdentity } from "../scripts/plugin-identity.mjs";

export const { name: pluginName, claudeEnv } = pluginIdentity();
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

export function copyShared(root) {
  fs.cpSync(path.resolve(import.meta.dirname, ".."), path.join(root, "shared"), {
    recursive: true, filter: src => src !== import.meta.dirname,
  });
}

// A scratch copy without test folders. By default keep the current name and all installed skills.
export function pluginCopy({ name, skills } = {}) {
  const { root } = scratch();
  const repo = path.resolve(import.meta.dirname, "../..");
  copyShared(root);
  for (const dir of [".claude-plugin", "agents", "hooks"]) fs.cpSync(path.join(repo, dir), path.join(root, dir), { recursive: true });
  if (name !== undefined) {
    const manifest = path.join(root, ".claude-plugin/plugin.json");
    fs.writeFileSync(manifest, JSON.stringify({ ...JSON.parse(fs.readFileSync(manifest, "utf8")), name }));
  }
  for (const folder of skills ?? fs.readdirSync(path.join(repo, "skills"))) {
    const skill = path.join(repo, "skills", folder);
    fs.cpSync(skill, path.join(root, "skills", folder), { recursive: true, filter: src => src !== path.join(skill, "test") });
  }
  return { root, route: path.join(root, "shared/scripts/route.mjs") };
}

export const ROUTE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../scripts/route.mjs");

// The shipped rule folders of ADR-023, read here without the router code.
const RULE_DIRS = {
  "10x": path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../skills/10x-orchestrate/rules"),
  openspec: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../skills/openspec-orchestrate/rules"),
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
    readRule(path.resolve(import.meta.dirname, "../rules/top.md")),
  ].filter(Boolean).join("\n\n");
}

export function scratch({ id = "demo", nest = null } = {}) {
  const base = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "as-"));
  created.push(base);
  const root = nest ? path.join(base, nest) : base;
  fs.mkdirSync(root, { recursive: true });
  return { base, root, id };
}

// The project policy of the chain that made the project.
export const policyFile = (project) => path.join(project.root, project.policyFile ?? "context/foundation/orchestrate-policy.json");

// A test can opt into the real isolation and capture gates by supplying its own settings.
export function writeOverride(project, policy = {}) {
  const file = policyFile(project);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({
    isolation: { require: false }, claudeCapture: { require: false },
    ...project.defaults, ...policy,
  }));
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

// Keep the default CLI path covered for 10x. Other installed chains must be selected explicitly.
export function chainRunner({ id }) {
  return (project, args, options) => run(project, id === "10x" ? args : [...args, "--chain", id], options);
}

export const GOAL = "Add a retry counter to the status output so the report shows how often each step ran again";

export function chainRepo(fixture) {
  const run = chainRunner(fixture);
  function repo({ policy = { isolation: { require: true } }, ...options } = {}) {
    const project = fixture.makeProject({ policy, ...options });
    gitInit(project);
    git(project, ["add", "-A"]);
    git(project, ["commit", "-q", "-m", "chore: project"]);
    project.top = project.base;
    return project;
  }

  // A linked worktree of `main` under .claude/worktrees/, on a new branch, as the orchestrator makes it.
  // The returned project object points at the run root inside the worktree.
  function worktree(main, branch = `orchestrate/${main.id}`, name = `orchestrate-${main.id}`) {
    const top = path.join(main.base, ".claude/worktrees", name);
    git(main, ["worktree", "add", "-q", "-b", branch, top]);
    const prefix = path.relative(main.base, main.root);
    const root = prefix ? path.join(top, prefix) : top;
    const changeDir = path.join(root, fixture.liveRoot, main.id);
    return {
      id: main.id, base: main.base, top, root, policyFile: main.policyFile, changeDir,
      agentDir: path.join(changeDir, "orchestrate"), planFile: main.planFile ? path.join(changeDir, "plan.md") : null,
    };
  }

  const initIn = (project, extra = []) => run(project, ["init", project.id, "--goal", GOAL, ...extra], { env: gitEnv(project) });
  const nextIn = (project) => run(project, ["next", project.id], { env: gitEnv(project) });
  const gw = (wt, args) => git(wt, ["-C", wt.top, ...args]);
  const head = (wt) => gw(wt, ["rev-parse", "HEAD"]);

  function freshRun(extra = []) {
    const main = repo();
    const wt = worktree(main);
    const res = initIn(wt, extra);
    assert.equal(res.status, 0, res.stdout + res.stderr);
    return { main, wt, res };
  }

  return { repo, worktree, initIn, nextIn, run, gw, head, freshRun };
}

// 10 commits: f9 in all of them, f4 in the first 4, g1..g4 once each, README.md in the last (excluded).
// Counts of the non-excluded paths: [1,1,1,1,4,9], threshold 4.
export function dryRunRepo(project, prefix = "") {
  gitInit(project);
  for (let i = 1; i <= 9; i++) {
    const files = [`${prefix}f9.js`];
    if (i <= 4) files.push(`${prefix}f4.js`, `${prefix}g${i}.js`);
    commitFiles(project, files, { message: `c${i}` });
  }
  commitFiles(project, [`${prefix}README.md`], { message: "c10" });
}
