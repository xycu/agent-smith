import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { cleanupAll, writeResult, readLogEntries, readReportFile } from "./helpers.mjs";
import { chains } from "./chains.mjs";
import { fixture, archiveFixture } from "./claude-runner-cases.mjs";

after(cleanupAll);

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
