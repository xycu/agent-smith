// The per-run lock of init, next and usage (run-state-lock). Black-box through the CLI; TMPDIR points the lock into a
// scratch directory the test controls.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { cleanupAll, run, writeLog, writeMetaFile, entry } from "../../../shared/test/helpers.mjs";
import { runLockPath } from "../../../shared/scripts/state.mjs";
import { liveRunDirectory } from "../../../shared/scripts/run-lock.mjs";
import { removeTree } from "../../../shared/scripts/remove-tree.mjs";
import { makeProject } from "./fixture.mjs";

const lockDirs = [];
after(() => {
  cleanupAll();
  for (const dir of lockDirs.splice(0)) removeTree(dir);
});

const FLAGS = ["--tokens", "1200"];

function setup(project, extra = []) {
  writeLog(project, [entry(1, "plan")]);
  writeMetaFile(project, { id: "demo", goal: "fix typo", rigor: { level: "standard" } });
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "lock-")));
  lockDirs.push(tmp);
  const lock = path.join(tmp, path.basename(runLockPath(project.agentDir)));
  // runLockPath uses this process's os.tmpdir(); only the file name is reused.
  return { env: { TMPDIR: tmp }, tmp, lock, logFile: path.join(project.agentDir, "run.jsonl"), extra };
}

const usage = (project, env, chain = []) => run(project, ["usage", project.id, "1", ...FLAGS, ...chain], { env });
const leftovers = (tmp) => fs.readdirSync(tmp).filter((f) => f.endsWith(".lock") || f.endsWith(".tmp") || f.endsWith(".takeover"));

// A live pid that is not the router's own: the test process.
const holdLive = (lock) => fs.writeFileSync(lock, String(process.pid));

function deadPid() {
  const r = spawnSync(process.execPath, ["-e", "0"]);
  return r.pid;
}

test("1.1a live lock halts next and usage, run.jsonl unchanged", () => {
  const project = makeProject();
  const { env, lock, logFile, tmp } = setup(project);
  holdLive(lock);
  const before = fs.readFileSync(logFile, "utf8");
  for (const res of [usage(project, env), run(project, ["next", project.id], { env })]) {
    assert.equal(res.status, 1);
    assert.equal(res.json.action, "halt");
    assert.match(res.json.reason, /Another init, next or usage of change demo is running/);
    assert.ok(res.json.reason.includes(lock));
    assert.ok(res.json.reason.includes(`ps -p ${process.pid} -o command=`));
    assert.match(res.json.reason, /removes the lock file and retries\. Nothing was written\./);
  }
  assert.equal(fs.readFileSync(logFile, "utf8"), before);
  assert.equal(fs.readFileSync(lock, "utf8"), String(process.pid), "a held lock is not touched");
  assert.deepEqual(leftovers(tmp), [path.basename(lock)]);
});

test("1.1b a lock of a dead pid is replaced and the command runs", () => {
  const project = makeProject();
  const { env, lock, tmp } = setup(project);
  fs.writeFileSync(lock, String(deadPid()));
  const res = usage(project, env);
  assert.equal(res.status, 0, res.stdout);
  assert.equal(res.json.attached, true);
  assert.deepEqual(leftovers(tmp), []);
});

test("1.1g a stale lock with a guard held by a live pid halts after the wait and keeps the lock", () => {
  const project = makeProject();
  const { env, lock, tmp } = setup(project);
  fs.writeFileSync(lock, String(deadPid()));
  fs.writeFileSync(`${lock}.takeover`, String(process.pid));
  const before = fs.readFileSync(lock, "utf8");
  const res = usage(project, env);
  assert.equal(res.status, 1);
  assert.equal(res.json.action, "halt");
  assert.ok(res.json.reason.includes(`${lock}.takeover`));
  assert.match(res.json.reason, /removes the guard file and retries\. Nothing was written\./);
  assert.equal(fs.readFileSync(lock, "utf8"), before);
  assert.deepEqual(leftovers(tmp).sort(), [path.basename(lock), `${path.basename(lock)}.takeover`].sort());
});

test("1.1h a stale lock with a guard of a dead pid halts with removal advice and leaves both files", () => {
  const project = makeProject();
  const { env, lock, tmp } = setup(project);
  fs.writeFileSync(lock, String(deadPid()));
  fs.writeFileSync(`${lock}.takeover`, String(deadPid()));
  const res = usage(project, env);
  assert.equal(res.status, 1);
  assert.match(res.json.reason, /Remove that file when no router runs/);
  assert.ok(res.json.reason.includes(`${lock}.takeover`));
  assert.equal(leftovers(tmp).length, 2);
});

test("1.1i a native lock with a dead owner is retained and creates no guard", () => {
  const project = makeProject();
  const { env, lock, tmp } = setup(project);
  const body = JSON.stringify({ pid: deadPid(), childPid: null, processGroup: true, native: { threadId: "t1" } });
  fs.writeFileSync(lock, body);
  const res = usage(project, env);
  assert.equal(res.status, 1);
  assert.match(res.json.reason, /native ownership unresolved/);
  assert.equal(fs.readFileSync(lock, "utf8"), body);
  assert.deepEqual(leftovers(tmp), [path.basename(lock)]);
});

test("1.1b an unparsable lock is stale", () => {
  const project = makeProject();
  const { env, lock } = setup(project);
  fs.writeFileSync(lock, "junk");
  assert.equal(usage(project, env).status, 0);
});

test("a dead execution owner with uncertain child termination retains its lock", () => {
  const project = makeProject();
  const { env, lock, tmp } = setup(project);
  for (const owner of [
    { pid: deadPid(), childPid: null, processGroup: true },
    { pid: deadPid(), childPid: null, processGroup: true, native: { threadId: null } },
    { pid: deadPid(), childPid: deadPid(), processGroup: true, native: { threadId: "saved-flat-prompt" } },
    { pid: deadPid(), childPid: deadPid(), processGroup: false },
  ]) {
    const contents = JSON.stringify(owner);
    fs.writeFileSync(lock, contents);
    const result = usage(project, env);
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.json.reason, /execution.*lock|lock.*execution/i);
    assert.equal(fs.readFileSync(lock, "utf8"), contents);
    assert.deepEqual(leftovers(tmp), [path.basename(lock)]);
  }
});

test("1.1c no lock file remains after a normal run or a halting run", () => {
  const project = makeProject();
  const { env, tmp } = setup(project);
  assert.equal(usage(project, env).status, 0);
  assert.deepEqual(leftovers(tmp), []);
  const second = usage(project, env, ["--tool-uses", "x"]);
  assert.equal(second.status, 1);
  assert.deepEqual(leftovers(tmp), []);
  run(project, ["next", project.id], { env });
  assert.deepEqual(leftovers(tmp), []);
});

test("1.1d status ignores a held lock", () => {
  const project = makeProject();
  const { env, lock } = setup(project);
  holdLive(lock);
  const res = run(project, ["status", project.id], { env });
  assert.equal(res.status, 0);
  assert.ok(res.json);
});

test("1.1f a lock made by temp-and-link carries its pid at once", () => {
  const project = makeProject();
  const { env, lock, tmp } = setup(project);
  const pidFile = path.join(tmp, "pid.tmp");
  fs.writeFileSync(pidFile, String(process.pid));
  fs.linkSync(pidFile, lock);
  fs.unlinkSync(pidFile);
  assert.equal(fs.readFileSync(lock, "utf8"), String(process.pid));
  assert.equal(usage(project, env).status, 1);
});

const WORKER = path.join(import.meta.dirname, "run-lock-worker.mjs");
const worker = (args, env) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [WORKER, ...args], { env: { ...process.env, ...env } });
  let out = "";
  let err = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { err += d; });
  child.on("close", (code) => (code === 0 ? resolve(JSON.parse(out)) : reject(new Error(`worker exit ${code}: ${err}`))));
});

// A helper of the child (a git over the network) outlives it briefly; clearChild waits for the group instead of calling it alive.
test("clearChild waits for a lingering process-group member to exit", { skip: process.platform === "win32" }, async () => {
  const { lockRunDirectory } = await import("../../../shared/scripts/run-lock.mjs");
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "lock-drain-")));
  lockDirs.push(tmp);
  const previous = process.env.TMPDIR;
  process.env.TMPDIR = tmp;
  let lock;
  try {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(tmp, "root-")));
    lock = lockRunDirectory(root, "drain", "10x", (reason) => { throw new Error(reason); });
    // The leader exits at once; its helper keeps the group alive for 700 ms.
    const child = spawn("sh", ["-c", "sleep 0.7 &"], { detached: true, stdio: "ignore" });
    lock.setChild(child.pid);
    await new Promise((resolve) => child.on("close", resolve));
    const start = Date.now();
    lock.clearChild(true);
    assert.ok(Date.now() - start >= 300, "clearChild must have waited for the helper");
  } finally {
    lock?.release();
    if (previous === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = previous;
  }
});

// LOCK_MODULE (absolute path) runs the same harness against another run-lock.mjs, e.g. the pre-fix source.
test("1.2a many processes over stale locks never hold one lock at the same time", { timeout: 120000 }, async () => {
  const ROUNDS = 120;
  const PROCS = 6;
  const SLOT = 40;
  const HOLD = 10;
  const base = fs.realpathSync(fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "lock-multi-")));
  lockDirs.push(base);
  const root = path.join(base, "root");
  const tmp = path.join(base, "tmp");
  fs.mkdirSync(root);
  fs.mkdirSync(tmp);
  const dead = deadPid();
  for (let r = 0; r < ROUNDS; r++) {
    const name = path.basename(runLockPath(liveRunDirectory(root, `r${r}`, "10x")));
    fs.writeFileSync(path.join(tmp, name), String(dead));
  }
  const startAt = performance.timeOrigin + performance.now() + 1500;
  const env = { TMPDIR: tmp, ...(process.env.LOCK_MODULE ? { LOCK_MODULE: process.env.LOCK_MODULE } : {}) };
  const results = await Promise.all(Array.from({ length: PROCS }, () => worker([root, "r", ROUNDS, startAt, SLOT, HOLD], env)));
  for (let r = 0; r < ROUNDS; r++) {
    const held = results.flat().filter((i) => i.round === r).sort((a, b) => a.start - b.start);
    assert.ok(held.length >= 1, `round ${r}: no process held the lock`);
    for (let i = 1; i < held.length; i++) {
      // Under 2 ms is clock noise between processes; an unfixed overlap is about the hold time.
      assert.ok(held[i].start >= held[i - 1].end - 2,
        `round ${r}: held intervals overlap: [${held[i - 1].start}, ${held[i - 1].end}] and [${held[i].start}, ${held[i].end}]`);
    }
  }
  assert.deepEqual(leftovers(tmp), []);
});
