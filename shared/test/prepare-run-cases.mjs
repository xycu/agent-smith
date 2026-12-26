import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { run, git, gitEnv, policyFile } from "./helpers.mjs";
import { PREPARE_RUN, REAL_GIT, relChange, setup } from "./prepare-run-helpers.mjs";

export const GOAL = "Add a retry counter to the status output so the report shows how often each step ran again";

export function success(p, expected, options) {
  const out = setup(p, options);
  assert.equal(out.reason, null, JSON.stringify(out));
  assert.equal(out.case, expected);
  return out;
}

// The isolation switch as the real loadPolicy and isolationOn of `scripts` read it.
export function effectiveIsolation(p, scripts = path.dirname(PREPARE_RUN)) {
  const code = `import {loadPolicy} from ${JSON.stringify(pathToFileURL(path.join(scripts, "state.mjs")).href)};
import {isolationOn} from ${JSON.stringify(pathToFileURL(path.join(scripts, "isolation.mjs")).href)};
console.log(JSON.stringify(isolationOn(loadPolicy(${JSON.stringify(p.chain)}))));`;
  const parity = spawnSync(process.execPath, ["--input-type=module", "-e", code], { cwd: p.root, env: gitEnv(p), encoding: "utf8", timeout: 120000 });
  assert.equal(parity.status, 0, parity.stderr);
  return JSON.parse(parity.stdout);
}

export function linked(p, branch = "orchestrate/demo", name = "custom checkout") {
  const top = path.join(p.base, name);
  git(p, ["worktree", "add", "-qb", branch, top]);
  return { ...p, root: path.join(top, path.relative(p.base, p.root)), top };
}

export function override(p, value) {
  fs.writeFileSync(policyFile(p), JSON.stringify(value));
}

// Everything a halted command must leave alone: project files, refs, worktrees, exclude lines and setup files.
export function projectState(p) {
  const gitDir = path.join(p.base, ".git");
  const files = fs.readdirSync(p.base, { recursive: true, withFileTypes: true })
    .filter((item) => !item.isDirectory()).map((item) => path.join(item.parentPath, item.name))
    .filter((file) => !file.startsWith(gitDir + path.sep)).sort();
  return {
    files: files.map((file) => [file, fs.readFileSync(file, "utf8")]),
    ...(fs.existsSync(gitDir) ? {
      refs: git(p, ["for-each-ref"]), worktrees: git(p, ["worktree", "list", "--porcelain"]),
      exclude: fs.readFileSync(path.join(gitDir, "info/exclude"), "utf8"),
      setup: fs.readdirSync(gitDir).filter((name) => name.includes("-setup-")),
    } : {}),
  };
}

export function snapshot(file) {
  const stat = fs.lstatSync(file);
  return { mtime: stat.mtimeMs, mode: stat.mode, bytes: fs.readFileSync(file, "utf8") };
}

export function setupRecord(p, suffix = "pending") {
  return path.join(p.base, ".git", `orchestrate-setup-orchestrate%2Fdemo.${suffix}`);
}

export const dependencyManifest = { dependencies: { fixture: "1.0.0" } };
export const dependencyIgnore = "node_modules/\n.pnp.cjs\n.yarn/install-state.gz\n";
export const installed = 'fs.mkdirSync("node_modules", { recursive: true }); fs.writeFileSync("node_modules/ready", "installed");';
export const hookPolicy = (readiness) => ({ isolation: { require: true }, readiness });

export function assertGateRetry(p, out) {
  assert.equal(out.runRoot, null);
  assert.ok(out.reason.includes(p.root), out.reason);
  assert.match(out.reason, /Retry setup from the original project root/);
  assert.equal(fs.existsSync(setupRecord(p, "lock")), false);
  assert.equal(JSON.parse(fs.readFileSync(setupRecord(p), "utf8")).copyComplete, true);
  assert.equal(fs.existsSync(path.join(p.changeDir, "change.md")), true);
}

export function freshnessState(p) {
  return {
    ...originalState(p),
    registrations: git(p, ["worktree", "list", "--porcelain"]),
    exclude: fs.readFileSync(path.join(p.base, ".git/info/exclude")),
    fetchHead: fs.readFileSync(path.join(p.base, ".git/FETCH_HEAD")),
    setupFiles: fs.readdirSync(path.join(p.base, ".git")).filter((name) => name.startsWith("orchestrate-setup-")),
    targetExists: fs.existsSync(path.join(p.root, ".claude/worktrees/orchestrate-demo")),
  };
}

export function copyConflict(p) {
  const source = path.join(p.changeDir, "change.md");
  const bytes = fs.readFileSync(source);
  fs.unlinkSync(source);
  fs.mkdirSync(source);
  const out = setup(p);
  assert.equal(out.case, "created");
  assert.equal(out.copied, false);
  assert.match(out.reason, /Copy source and destination types differ/);
  return {
    out,
    fix() {
      fs.rmdirSync(source);
      fs.writeFileSync(source, bytes);
    },
  };
}

export async function waitFor(file) {
  const deadline = Date.now() + 60000;
  while (!fs.existsSync(file)) {
    assert.ok(Date.now() < deadline, `Timed out waiting for ${file}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

export function cleanup(p, saved, { env = {}, input = JSON.stringify(saved), preload = null, args = [] } = {}) {
  const res = spawnSync(process.execPath, [...(preload ? ["--import", preload] : []), PREPARE_RUN,
    "demo", "--chain", p.chain, "--cleanup", ...args], {
    cwd: p.root, env: { ...gitEnv(p), ...env }, input, encoding: "utf8", timeout: 120000,
  });
  let json;
  try { json = JSON.parse(res.stdout); } catch { /* usage errors have no JSON */ }
  return { ...res, json };
}

export function cleanSuccess(p, saved, options) {
  const res = cleanup(p, saved, options);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.json?.reason, null, res.stdout);
  assert.equal(res.json.runRoot, saved.runRoot);
  return res.json;
}

export function initialize(p, saved = success(p, "created"), flags = []) {
  const res = run({ ...p, root: saved.runRoot }, ["init", "demo", "--goal", GOAL, "--chain", p.chain, ...flags], { env: gitEnv(p) });
  assert.ok(["run", "done", "archive"].includes(res.json?.action), res.stdout + res.stderr);
  const file = path.join(saved.runRoot, relChange(p.chain), "orchestrate/meta.json");
  const meta = JSON.parse(fs.readFileSync(file));
  assert.match(meta.startCommit, /^[0-9a-f]{40,64}$/);
  return { saved, res, meta, file };
}

export function originalState(p) {
  return {
    index: fs.readFileSync(path.join(p.base, ".git/index")),
    config: fs.readFileSync(path.join(p.base, ".git/config")),
    head: git(p, ["rev-parse", "HEAD"]),
    branch: git(p, ["symbolic-ref", "HEAD"]),
    refs: git(p, ["show-ref"]),
  };
}

export function blob(p, meta, file) {
  const prefix = path.relative(p.base, p.root);
  const name = path.posix.join(prefix.split(path.sep).join("/"), relChange(p.chain), file);
  const res = spawnSync(REAL_GIT, ["show", `${meta.startCommit}:${name}`], { cwd: p.base, env: gitEnv(p) });
  assert.equal(res.status, 0, res.stderr.toString());
  return res.stdout;
}

export function configurePrefix(p, prefix = "codex/", extras = {}) {
  const file = policyFile(p);
  const policy = JSON.parse(fs.readFileSync(file));
  policy.isolation = { ...policy.isolation, branchPrefix: prefix, ...extras };
  fs.writeFileSync(file, JSON.stringify(policy));
  git(p, ["add", "--", path.relative(p.base, file)]);
  git(p, ["commit", "-qm", "configured run prefix"]);
}
