import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { once } from "node:events";
import { spawn, spawnSync } from "node:child_process";
import { cleanupAll, writeResult, readLogEntries, readReportFile } from "./helpers.mjs";
import { chains } from "./chains.mjs";
import { fixture, archiveFixture, failingSigner, runner, shell } from "./claude-runner-cases.mjs";

after(cleanupAll);

test("cancelled preflight leaves its probe folder ignored", async () => {
  // The probe folder does not depend on the chain. A built plugin holds only one, so take the first.
  const chain = chains[0].id;
  const w = fixture(chain);
  const started = path.join(w.dir, "started");
  // A claude that hangs until the runner cancels it, after it has started.
  fs.writeFileSync(path.join(w.dir, "claude"), "#!/bin/sh\n: > " + shell(started) + "\nexec sleep 20\n", { mode: 0o755 });
  const child = spawn(process.execPath, [runner, w.p.id, "--chain", chain], { cwd: w.p.root, env: w.env, stdio: ["pipe", "pipe", "pipe"] });
  child.stderr.resume();
  let stdout = "";
  child.stdout.on("data", bytes => { stdout += bytes; });
  const closed = once(child, "close");
  child.stdin.end(JSON.stringify(w.action));
  for (const end = Date.now() + 10000; !fs.existsSync(started);) {
    assert.ok(Date.now() < end, "the fake claude never started");
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  child.kill("SIGTERM");
  await closed;
  const result = JSON.parse(stdout);
  assert.equal(result.completed, false);
  assert.match(result.reason, /^Execution suspended: /);
  const probes = fs.readdirSync(w.p.changeDir).filter(name => name.startsWith(".orchestrate-probe-"));
  assert.equal(probes.length, 1);
  assert.equal(fs.readFileSync(path.join(w.p.changeDir, probes[0], ".gitignore"), "utf8"), "*\n");
  const status = spawnSync("git", ["status", "--porcelain", "-uall"], { cwd: w.p.root, env: w.env, encoding: "utf8" });
  assert.equal(status.status, 0, status.stderr);
  assert.doesNotMatch(status.stdout, /orchestrate-probe-/);
});

for (const { id: chain } of chains) {
  for (const byFile of [false, true]) test(`${chain}: headless Claude exact ${byFile ? "file" : "inline"} action, foreground leaves and unavailable accounting`, () => {
    const w = fixture(chain, { prompts: { byFile } }, { leaf: true });
    for (const field of ["root","change","chain","host","model","effort","agent","n","resultFile","prompt","provider"]) {
      assert.equal(w.execute({ ...w.action, [field]: "wrong" }).launched, false, field);
    }
    if (byFile) assert.equal(w.execute({ ...w.action, promptFile: "wrong" }).launched, false);
    const result = w.execute();
    assert.equal(result.completed, true, result.reason);
    assert.equal(result.launched, true);
    assert.equal(fs.readFileSync(path.join(w.dir, "work.txt"), "utf8"), w.action.prompt);
    const args = JSON.parse(fs.readFileSync(path.join(w.dir, "args.json")));
    for (const key of ["model","effort","agent"]) assert.equal(args[args.indexOf("--" + key) + 1], w.action[key]);
    assert.equal(result.usageEvidence.status, "unavailable");
    assert.equal(result.usageEvidence.invocation, undefined);
    assert.equal(result.result.usage.totalTokens, undefined);
    assert.ok(result.result.usage.durationMs >= 0);
    assert.deepEqual(fs.readdirSync(w.tmp), []);
    writeResult(w.p, result.result);
    w.call(["next", w.p.id]);
    const status = w.call(["status", w.p.id, "--report"]).json;
    assert.equal(status.usageCoverage.unavailable, 1);
    assert.equal(status.tokens.stepsWithFigures, 0);
    assert.match(readReportFile(w.p), /incomplete-capture/);
    const pair = w.call(["compare", w.p.id, "--baseline", w.p.root, "--routed", w.p.root, "--unpinned"]).json;
    assert.equal(pair.routed.usageCoverage.unavailable, 1);
    assert.doesNotMatch(JSON.stringify(pair), /987654/);
  });

  test(`${chain}: archive validates exact prompt, agent and target before moving with the original lock`, () => {
    const { w, p, archive } = archiveFixture(chain);
    for (const key of ["agent","prompt","archivePath"]) {
      const invalid = w.execute({ ...archive, [key]: "other" });
      assert.equal(invalid.launched, false);
      assert.match(invalid.reason, new RegExp(key));
    }
    const moveTo = path.join(p.root, archive.archivePath);
    fs.mkdirSync(path.dirname(moveTo), { recursive: true });
    w.setMode({ skill: chain === "10x" ? "10x-archive" : null, moveFrom: p.changeDir, moveTo });
    const result = w.execute(archive);
    assert.equal(result.completed, true, result.reason);
    assert.match(result.reply, /^RESULT:/);
    assert.equal(fs.existsSync(p.changeDir), false);
    assert.deepEqual(fs.readdirSync(w.tmp), []);
  });

  for (const outcome of ["cli-error", "malformed", "invalid-status", "blocked", "failed"]) {
    test(`${chain}: archive ${outcome} reports the reply and lock disposition`, () => {
      const { w, p, archive } = archiveFixture(chain);
      const settled = outcome === "blocked" || outcome === "failed";
      const reply = outcome === "malformed" ? "RESULT: {" : "RESULT: " + JSON.stringify({ status: outcome === "cli-error" ? "done" : outcome });
      const terminal = outcome === "cli-error" ? { subtype: "error_max_turns", is_error: true } : undefined;
      w.setMode({ skill: chain === "10x" ? "10x-archive" : null, reply, terminal });
      const result = w.execute(archive);
      assert.equal(result.launched, true, result.reason);
      assert.equal(result.completed, settled, result.reason);
      if (settled) {
        assert.equal(result.reply, reply);
        assert.equal(result.result.status, outcome);
        assert.deepEqual(fs.readdirSync(w.tmp), []);
      } else {
        assert.equal(result.reply, undefined);
        assert.equal(result.result, null);
        assert.match(result.reason, /^Execution suspended: native ownership unresolved/);
        assert.match(result.reason, outcome === "cli-error" ? /archive did not complete/ : /invalid (JSON|status)/);
        assert.match(w.call(["next", p.id]).json.reason, /native ownership unresolved/);
      }
    });
  }
}

for (const { id: chain } of chains) {
  test(`${chain}: a refused commit proof names the trial and the signing failure, then the same action passes`, () => {
    const { w, p, archive } = archiveFixture(chain);
    w.setMode({ skill: chain === "10x" ? "10x-archive" : null, moveFrom: p.changeDir, moveTo: path.join(p.root, archive.archivePath) });
    fs.mkdirSync(path.dirname(path.join(p.root, archive.archivePath)), { recursive: true });
    const { GIT_CONFIG_GLOBAL } = w.env;
    w.env.GIT_CONFIG_GLOBAL = failingSigner(w);
    const refused = w.execute(archive);
    assert.equal(refused.launched, false);
    assert.match(refused.reason, /^Claude could not demonstrate the required tool permissions and effective guard decisions\. Not proven: bash\. /);
    assert.match(refused.reason, / Bash output: .*gpg failed to sign.*failed to write commit object$/);
    assert.equal(fs.existsSync(path.join(w.dir, "work.txt")), false);
    assert.deepEqual(fs.readdirSync(w.tmp), []);
    w.env.GIT_CONFIG_GLOBAL = GIT_CONFIG_GLOBAL;
    const retry = w.execute(archive);
    assert.equal(retry.completed, true, retry.reason);
  });

  test(`${chain}: the refusal bounds and cleans the Bash output and names every unproven trial`, () => {
    const w = fixture(chain);
    w.setMode({ skippedProbe: "Write", bashError: "DROPPED" + "界".repeat(400) + "\n\u001b[31mfatal:\u202e no\r\nkey\u0000 " });
    const { launched, reason } = w.execute();
    assert.equal(launched, false);
    assert.match(reason, / Not proven: write, bash\. /);
    const output = reason.split(" Bash output: ")[1];
    assert.match(output, /^界+ \[31mfatal: no key$/);
    assert.ok(Buffer.byteLength(output) <= 512);
    // Only a failed Bash call has output, and the guard's expected denial is no failure.
    w.setMode({ skippedProbe: "Write" });
    const silent = w.execute().reason;
    assert.match(silent, / Not proven: write\. /);
    assert.doesNotMatch(silent, /Bash output/);
  });

  test(`${chain}: verified unsuccessful results and settled malformed replies release ownership`, () => {
    for (const status of ["failed", "blocked", "malformed", "cli-error"]) {
      const reply = status === "malformed" ? "RESULT: {" : "RESULT: " + JSON.stringify({ status: status === "cli-error" ? "done" : status });
      const terminal = status === "cli-error" ? { subtype: "error_max_turns", is_error: true } : undefined;
      const w = fixture(chain, {}, { reply, terminal });
      const result = w.execute();
      assert.equal(result.launched, true, result.reason);
      assert.deepEqual(fs.readdirSync(w.tmp), []);
      assert.equal(result.completed, ["failed", "blocked"].includes(status));
      if (result.completed) {
        assert.equal(result.result.status, status);
        continue;
      }
      assert.equal(result.result, null);
      assert.match(result.reason, status === "malformed" ? /invalid JSON/ : /exited unsuccessfully/);
      writeResult(w.p, { status: "unknown", note: result.reason, usage: result.usage, usageEvidence: result.usageEvidence });
      w.call(["next", w.p.id]);
      const row = readLogEntries(w.p).find(e => e.n === w.action.n);
      assert.equal(row.result.status, "unknown");
      assert.ok(Number.isSafeInteger(row.usage.durationMs) && row.usage.durationMs >= 0);
      assert.deepEqual(row.usage, result.usage);
      assert.equal(row.usageEvidence.status, "unavailable");
      assert.deepEqual(row.usageEvidence, result.usageEvidence);
      assert.equal(w.call(["usage", w.p.id, String(row.n), "--tokens", "1"]).json.attached, false);
    }
  });
}

test("headless Claude accepts Claude Code 2.1.304 and later", () => {
  // The check does not depend on the chain. A built plugin holds only one, so take the first.
  const chain = chains[0].id;
  for (const claudeCodeVersion of ["2.1.304", "2.1.311", "2.2.0", "3.0.0"]) {
    const w = fixture(chain, {}, { claudeCodeVersion });
    const result = w.execute();
    assert.equal(result.completed, true, `${claudeCodeVersion}: ${result.reason}`);
    assert.equal(result.launched, true, claudeCodeVersion);
  }
  for (const claudeCodeVersion of ["2.1.303", "2.0.999", "2.1", "2.1.304-beta", "v2.1.304"]) {
    const w = fixture(chain, {}, { claudeCodeVersion });
    const refused = w.execute();
    assert.equal(refused.launched, false, claudeCodeVersion);
    assert.equal(refused.completed, false, claudeCodeVersion);
    assert.match(refused.reason, /Claude Code "/, claudeCodeVersion);
    assert.ok(refused.reason.includes(JSON.stringify(claudeCodeVersion)), refused.reason);
    assert.match(refused.reason, /version 2\.1\.304 or later is required/);
  }
});
