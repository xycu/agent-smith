// Atomic state publication, locked temp cleanup and log integrity through both chains.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { cleanupAll, git, gitInit, writeResult, readLogEntries } from "../../../shared/test/helpers.mjs";
import { writeFileAtomic, stateTempFiles, cleanupStateTemps, readLog, readMeta } from "../../../shared/scripts/state.mjs";
import { makeProject, planText, freshPlan as writePlan } from "./fixture.mjs";
import {
  TARGETS, GOAL, runIn, seed, addTemps, snapshot, commitAll, gitSnapshot, isolatedProject,
} from "../../../shared/test/run-state-cases.mjs";

const STATE_URL = new URL("../../../shared/scripts/state.mjs", import.meta.url).href;
after(cleanupAll);

for (const name of TARGETS) {
  test(`atomic ${name}: strings, Buffers, absence and existing permissions`, () => {
    const p = makeProject();
    const file = path.join(p.changeDir, name);
    const mask = process.umask(0o022);
    try {
      writeFileAtomic(file, "fresh π\n");
      assert.deepEqual(fs.readFileSync(file), Buffer.from("fresh π\n"));
      if (process.platform !== "win32") assert.equal(fs.statSync(file).mode & 0o777, 0o644);
      fs.chmodSync(file, 0o600);
      for (const value of ["replacement\n", Buffer.from([0, 255, 13, 10, 128])]) {
        writeFileAtomic(file, value);
        assert.deepEqual(fs.readFileSync(file), Buffer.from(value));
        if (process.platform !== "win32") assert.equal(fs.statSync(file).mode & 0o777, 0o600);
      }
      assert.equal(fs.existsSync(`${file}.${process.pid}.tmp`), false);
    } finally { process.umask(mask); }
  });
}

for (const existing of [false, true]) {
  for (const failure of ["inspect", "create", "permission", "write", "close", "rename"]) {
    test(`atomic failure ${failure}, existing=${existing}: target survives and owned temp is removed`, (t) => {
      const p = makeProject();
      const file = path.join(p.changeDir, "run.jsonl");
      const old = Buffer.from("old complete bytes\n");
      if (existing) fs.writeFileSync(file, old);
      const originalWrite = fs.writeFileSync;
      const originalClose = fs.closeSync;
      const fail = () => { throw new Error(`injected ${failure}`); };
      if (failure === "inspect") t.mock.method(fs, "lstatSync", fail);
      if (failure === "create") t.mock.method(fs, "openSync", fail);
      if (failure === "permission") {
        // Permission setup only runs when an existing regular target supplies its mode.
        if (!existing) return;
        t.mock.method(fs, "fchmodSync", fail);
      }
      if (failure === "write") t.mock.method(fs, "writeFileSync", (fd) => { originalWrite(fd, "partial"); fail(); });
      if (failure === "close") {
        let called = false;
        t.mock.method(fs, "closeSync", (fd) => { if (!called) { called = true; fail(); } originalClose(fd); });
      }
      if (failure === "rename") t.mock.method(fs, "renameSync", fail);
      assert.throws(() => writeFileAtomic(file, Buffer.from("new complete bytes\n")), new RegExp(`injected ${failure}`));
      t.mock.restoreAll();
      assert.equal(fs.existsSync(file), existing);
      if (existing) assert.deepEqual(fs.readFileSync(file), old);
      assert.equal(fs.existsSync(`${file}.${process.pid}.tmp`), false);
    });
  }
}

test("atomic collisions preserve existing regular files, symlinks and their targets", () => {
  const p = makeProject();
  const file = path.join(p.changeDir, "meta.json");
  const temp = `${file}.${process.pid}.tmp`;
  const other = path.join(p.changeDir, "other");
  fs.writeFileSync(file, "old");
  fs.writeFileSync(other, "other");
  for (const symlink of [false, true]) {
    if (symlink) fs.symlinkSync(other, temp);
    else fs.writeFileSync(temp, "foreign temp");
    const before = snapshot(p.changeDir);
    assert.throws(() => writeFileAtomic(file, "new"), { code: "EEXIST" });
    assert.deepEqual(snapshot(p.changeDir), before);
    fs.unlinkSync(temp);
  }
});

test("atomic cleanup failure exposes original failure and the cleanup error", (t) => {
  const p = makeProject();
  const file = path.join(p.changeDir, "report.md");
  fs.writeFileSync(file, "old");
  t.mock.method(fs, "renameSync", () => { throw new Error("publication failed"); });
  t.mock.method(fs, "unlinkSync", () => { throw new Error("unlink failed"); });
  assert.throws(() => writeFileAtomic(file, "new"), (e) => {
    assert.ok(e instanceof AggregateError);
    assert.match(e.message, /publication failed.*cleanup.*unlink failed/);
    assert.equal(e.cause.message, "publication failed");
    return true;
  });
  t.mock.restoreAll();
  assert.equal(fs.readFileSync(file, "utf8"), "old");
  assert.equal(fs.readFileSync(`${file}.${process.pid}.tmp`, "utf8"), "new");
});

for (const existing of [false, true]) {
  for (const boundary of ["before", "after"]) {
    test(`termination ${boundary} rename, existing=${existing}: complete old-or-new bytes`, async (t) => {
      const p = makeProject();
      const file = path.join(p.changeDir, "report.md");
      if (existing) fs.writeFileSync(file, "old complete bytes");
      const child = spawn(process.execPath, ["--input-type=module", "-e", `
        import fs from "node:fs";
        import { writeFileAtomic } from ${JSON.stringify(STATE_URL)};
        const rename = fs.renameSync;
        fs.renameSync = (...args) => {
          if (${JSON.stringify(boundary)} === "after") rename(...args);
          fs.writeSync(1, "barrier\\n");
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
        };
        writeFileAtomic(process.argv[1], Buffer.from("new complete bytes"));
      `, file], { cwd: p.root, stdio: ["ignore", "pipe", "pipe"] });
      t.after(() => child.kill("SIGKILL"));
      const closed = once(child, "close");
      let output = "";
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("rename barrier timed out")), 10000);
        child.once("error", reject);
        child.once("exit", () => { clearTimeout(timer); reject(new Error(`child exited before barrier: ${output}`)); });
        child.stdout.on("data", (chunk) => { output += chunk; if (output.includes("barrier")) { clearTimeout(timer); resolve(); } });
      });
      child.kill("SIGKILL");
      assert.equal((await closed)[1], "SIGKILL");
      assert.equal(fs.existsSync(file), boundary === "after" || existing);
      if (fs.existsSync(file)) assert.equal(fs.readFileSync(file, "utf8"), boundary === "after" ? "new complete bytes" : "old complete bytes");
      const temp = `${file}.${child.pid}.tmp`;
      assert.equal(fs.existsSync(temp), boundary === "before");
      if (boundary === "before") assert.equal(fs.readFileSync(temp, "utf8"), "new complete bytes");
    });
  }
}

test("temp inspection and deletion failures are observable before publication", (t) => {
  const p = seed(makeProject(), "10x");
  const temps = addTemps(p);
  const before = snapshot(p.agentDir);
  t.mock.method(fs, "lstatSync", () => { throw new Error("inspection denied"); });
  assert.throws(() => stateTempFiles(p.agentDir), /inspection denied/);
  t.mock.restoreAll();
  t.mock.method(fs, "unlinkSync", () => { throw new Error("deletion denied"); });
  assert.throws(() => cleanupStateTemps(p.agentDir), /deletion denied/);
  t.mock.restoreAll();
  assert.deepEqual(snapshot(p.agentDir), before);
  assert.deepEqual(stateTempFiles(path.join(p.agentDir, "missing")), []);
  assert.deepEqual(stateTempFiles(p.agentDir).sort(), temps.sort());
});

test("isolated step commit excludes abandoned state temps", () => {
  const p = isolatedProject("10x");
  const start = runIn(p, ["init", p.id, "--goal", GOAL]);
  assert.equal(start.json.action, "run", start.stdout);
  writePlan(p, planText());
  writeResult(p, { status: "done", note: "planned" });
  const temps = addTemps(p);
  const res = runIn(p, ["next", p.id]);
  assert.equal(res.json.action, "run", res.stdout);
  assert.ok(readLogEntries(p)[0].commit);
  for (const file of temps) assert.equal(fs.existsSync(file), false);
  assert.doesNotMatch(git(p, ["-C", p.root, "ls-tree", "-r", "--name-only", "HEAD"]), /\.tmp$/m);
});

for (const [label, contents, values, lines] of [
  ["missing", null, [], []], ["empty", "", [], []], ["blank", "\n\r\n", [], []],
  ["legacy CRLF", "\r\n{\"old\":true,\"custom\":{\"value\":4}}\r\n{}\r\n", [{ old: true, custom: { value: 4 } }, {}], []],
  ["multiple physical lines", "{}\n{broken\n\n[]\r\n \r\nnull\n42\ntrue\n\"text\"\n{}", [{}, {}], [2, 4, 5, 6, 7, 8, 9]],
]) {
  test(`log reader ${label}: explicit inspection and strict default`, () => {
    const p = makeProject();
    const file = path.join(p.changeDir, "run.jsonl");
    if (contents !== null) fs.writeFileSync(file, contents);
    const result = readLog(file, { tolerant: true });
    assert.deepEqual(result.entries, values);
    assert.deepEqual(result.logProblems.map((problem) => problem.line), lines);
    for (const problem of result.logProblems) {
      assert.equal(problem.file, file);
      assert.equal(typeof problem.reason, "string");
      assert.doesNotMatch(problem.reason, /broken|custom|text/);
    }
    if (lines.length) assert.throws(() => readLog(file), /line 2.*Preserve the damaged copy.*git show <sha>:\.\//);
    else assert.deepEqual(readLog(file), result);
  });
}

test("log read failures identify the file with a null line and strict reads refuse", (t) => {
  const p = makeProject();
  const file = path.join(p.changeDir, "run.jsonl");
  t.mock.method(fs, "readFileSync", () => { throw Object.assign(new Error("private content"), { code: "EACCES" }); });
  assert.deepEqual(readLog(file, { tolerant: true }), {
    entries: [], logProblems: [{ file, line: null, reason: "Cannot read log (EACCES)" }],
  });
  assert.throws(() => readLog(file), /EACCES/);
  t.mock.restoreAll();
});

test("metadata reader reserves its fallback for absence and preserves legacy fields", () => {
  const p = makeProject();
  const file = path.join(p.changeDir, "meta.json");
  const fallback = { absent: true };
  assert.equal(readMeta(file, fallback), fallback);
  const legacy = { custom: { value: 4 } };
  for (const object of [{}, legacy]) {
    fs.writeFileSync(file, JSON.stringify(object));
    assert.deepEqual(readMeta(file, fallback), object);
  }
  for (const [reason, samples] of [
    ["Invalid JSON", ["", " \r\n\t", '{"private-marker":', "<<<<<<< private-marker\n{}\n======="]],
    ["Expected a JSON object", ["null", "[]", "42", "true", '"private-marker"']],
  ]) {
    for (const text of samples) {
      fs.writeFileSync(file, text);
      assert.throws(() => readMeta(file, fallback), (error) => {
        assert.ok(error.message.includes(`${file}: ${reason}`));
        assert.doesNotMatch(error.message, /private-marker/);
        return true;
      });
    }
  }
});

test("metadata reader reports non-ENOENT read failures without exposing filesystem error text", (t) => {
  const file = path.join(makeProject().changeDir, "meta.json");
  t.mock.method(fs, "readFileSync", () => { throw Object.assign(new Error("private content"), { code: "EACCES" }); });
  assert.throws(() => readMeta(file, {}), (error) => {
    assert.ok(error.message.includes(`${file}: Cannot read metadata (EACCES)`));
    assert.doesNotMatch(error.message, /private content/);
    return true;
  });
});

test("nested project recovery uses a project-relative Git revision path", () => {
  const p = seed(makeProject({ nest: "packages/app" }), "10x");
  gitInit(p);
  commitAll(p);
  const rel = "context/changes/demo/orchestrate/run.jsonl";
  assert.equal(JSON.parse(git(p, ["-C", p.root, "show", `HEAD:./${rel}`])).n, 1);
  fs.appendFileSync(path.join(p.agentDir, "run.jsonl"), "{damaged\n");
  const before = gitSnapshot(p);
  const res = runIn(p, ["init", p.id]);
  assert.equal(res.status, 1, res.stdout);
  assert.ok(res.json.reason.includes(`git show <sha>:./${rel}`), res.stdout);
  assert.deepEqual(gitSnapshot(p), before);
});
