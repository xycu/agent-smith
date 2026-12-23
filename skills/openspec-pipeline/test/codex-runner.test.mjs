import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { cleanupAll, readLogEntries, writeLog, gitInit, commitFiles } from "../../../shared/test/helpers.mjs";
import { removeTree } from "../../../shared/scripts/remove-tree.mjs";
import {
  codexFixture, execute, calls, metadataCalls, setMode, startRunner, waitForFile, runnerLeftovers,
} from "../../../shared/test/codex-helpers.mjs";
import { scratch } from "../../../shared/test/helpers.mjs";
import { assertNativeSuspension, failedTurn } from "../../../shared/test/codex-runner-cases.mjs";

after(cleanupAll);

test("an exec input stream fault prevents ordinary failure settlement", () => {
  const w = codexFixture("openspec", { mode: { ...failedTurn, rejectInput: true } });
  // Overflow the pipe so exiting without reading reports a write fault.
  const prompt = w.action.prompt + "\n" + "x".repeat(512 * 1024);
  const entries = readLogEntries(w.project);
  entries.at(-1).pendingPrompt = prompt;
  writeLog(w.project, entries);
  const result = execute(w, { ...w.action, prompt });
  assert.equal(result.status, 1, result.stdout);
  assert.equal(result.json.launched, true);
  assert.equal(result.json.exitCode, 1);
  assert.match(result.json.reason, /Codex input could not be sent/);
  assertNativeSuspension(w, result.json.reason);
  assert.deepEqual(metadataCalls(w.fixture), []);
});

test("fake child readiness guarantees immediate cancellation can be handled", async (t) => {
  const w = codexFixture("openspec", { mode: { hold: true, holdUntilRelease: true } });
  const bin = path.join(w.fixture, "bin/codex");
  const ready = 'fs.writeFileSync(path.join(fixture, "ready"), String(process.pid));';
  const source = fs.readFileSync(bin, "utf8");
  assert.ok(source.includes(ready));
  // Deliver cancellation at the earliest instant another process can observe readiness.
  fs.writeFileSync(bin, source.replace(ready, ready + '\nprocess.kill(process.pid, "SIGTERM");'));
  const running = startRunner(w);
  const release = path.join(w.fixture, "release");
  t.after(async () => {
    fs.writeFileSync(release, "yes");
    running.child.kill("SIGTERM");
    await running.closed;
  });
  await waitForFile(path.join(w.fixture, "ready"));
  await waitForFile(path.join(w.fixture, "terminating"));
  running.child.kill("SIGTERM");
  fs.writeFileSync(release, "yes");
  const result = await running.closed;
  assert.equal(result.json.exitCode, 0, result.stdout);
  assert.equal(result.json.signal, null, result.stdout);
  assert.equal(runnerLeftovers(w).filter(name => name.endsWith(".lock")).length, 1);
  assert.match(result.json.reason, /Execution suspended:/);
});

test("the OpenSpec CLI proof gives openspec no stdin pipe and a regular-file stdout", { skip: process.platform === "win32" && "shebang script" }, () => {
  // Codex's Linux sandbox refuses a stdin pipe (EPERM) and drops a Node child's socketpair output; macOS cannot
  // reproduce that, so the spawn options are asserted from inside the child.
  const base = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR ?? "/tmp"), "openspec-proof-"));
  try {
    const bin = path.join(base, "bin");
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, "openspec"), `#!/usr/bin/env node
const fs = require("node:fs");
const [stdin, stdout] = [fs.fstatSync(0), fs.fstatSync(1)];
fs.appendFileSync(process.env.OPENSPEC_RECORD, JSON.stringify({ stdinFifo: stdin.isFIFO(), stdinSocket: stdin.isSocket(), stdoutFile: stdout.isFile() }) + "\\n");
console.log(process.env.OPENSPEC_VERSION);
`, { mode: 0o755 });
    const record = path.join(base, "record.jsonl");
    const module = new URL("../../../shared/scripts/runner-toolkit.mjs", import.meta.url);
    const prove = (version) => {
      const scratch = fs.mkdtempSync(path.join(base, "scratch-"));
      return spawnSync(process.execPath, ["--input-type=module", "-e",
        `import { proveOpenspecCli } from ${JSON.stringify(module.href)}; proveOpenspecCli(${JSON.stringify(scratch)});`],
      { env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, OPENSPEC_RECORD: record, OPENSPEC_VERSION: version }, encoding: "utf8", timeout: 10000 });
    };
    const ok = prove("2.0.0");
    assert.equal(ok.status, 0, ok.stderr);
    assert.deepEqual(JSON.parse(fs.readFileSync(record, "utf8")), { stdinFifo: false, stdinSocket: false, stdoutFile: true });
    const old = prove("1.0.0");
    assert.equal(old.status, 1);
    assert.match(old.stderr, /OpenSpec 2\.0\.0 is required/);
  } finally { removeTree(base); }
});

test("a failing sandboxed probe's reason reaches the refusal through its synchronous stderr", () => {
  const w = codexFixture("openspec");
  gitInit(w.project);
  commitFiles(w.project, ["README.md"]);
  fs.writeFileSync(path.join(w.fixture, "bin/openspec"), "#!/bin/sh\necho 1.0.0\n", { mode: 0o755 });
  setMode(w, { checkToolkit: true });
  const res = execute(w);
  assert.equal(res.json.launched, false, res.stdout);
  assert.match(res.json.reason, /Codex output: .*OpenSpec 2\.0\.0 is required/);
  assert.equal(calls(w.fixture).some(c => c.args[0] === "exec"), false);
});
