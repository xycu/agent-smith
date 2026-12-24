import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { pluginName, cleanupAll, readLogEntries, writeLog, entry, readMetaFile, writeMetaFile } from "../../../shared/test/helpers.mjs";
import { waitForFile } from "../../../shared/test/codex-helpers.mjs";
import { writePlan, planText, writeReview } from "./fixture.mjs";
import { runner, fixture, archiveFixture } from "../../../shared/test/claude-runner-cases.mjs";

after(cleanupAll);

test("the Stop receipt hashes a multibyte reply across hook input chunks", () => {
  const reply = "界".repeat(128 * 1024) + '\nRESULT: {"status":"done"}';
  const w = fixture("10x", {}, { reply });
  const result = w.execute();
  assert.equal(result.completed, true, result.reason);
  assert.deepEqual(fs.readdirSync(w.tmp), []);
});

test("incompatible handshake, toolkit, privilege set or changed handoff refuses before work and allows retry", () => {
  const w = fixture("10x", { prompts: { byFile: true } });
  for (const mode of [{ missingHandshake: true }, { badHandshake: true }, { foreignAgent: true }, { missingSkill: true }, { disabledHooks: true },
    { changeHandoff: path.join(w.p.root, w.action.promptFile) }]) {
    w.setMode(mode);
    const refused = w.execute();
    assert.equal(refused.launched, false, JSON.stringify(mode));
    assert.equal(refused.completed, false);
    assert.match(refused.reason, /startup imports/i);
    assert.equal(fs.existsSync(path.join(w.dir, "work.txt")), false);
    assert.deepEqual(fs.readdirSync(w.tmp), []);
  }
  const meta = readMetaFile(w.p);
  meta.provenance.sections.hookFiles = "different-revision";
  writeMetaFile(w.p, meta);
  assert.match(w.execute().reason, /revision differs/);
});

test("preflight requires a fresh Stop after the last tool or assistant activity", () => {
  const w = fixture();
  for (const mode of [{ earlyProbeStop: true }, { assistantAfterStop: "preflight" }]) {
    w.setMode(mode);
    const refused = w.execute();
    assert.equal(refused.launched, false, refused.reason);
    assert.equal(fs.existsSync(path.join(w.dir, "work.txt")), false);
  }
  w.setMode({});
  const retry = w.execute();
  assert.equal(retry.completed, true, retry.reason);
});

test("headless archive refuses a TMPDIR that would move with the change", () => {
  const { w, p, archive } = archiveFixture("10x");
  w.setMode({ skill: "10x-archive" });
  w.env.TMPDIR = p.changeDir;
  const before = fs.readdirSync(p.changeDir).sort();
  const refused = w.execute(archive);
  assert.equal(refused.launched, false, refused.reason);
  assert.match(refused.reason, /temporary directory must be outside the run worktree/);
  assert.equal(fs.existsSync(path.join(w.dir, "args.json")), false);
  assert.deepEqual(fs.readdirSync(p.changeDir).sort(), before);
});

test("headless preflight requires a recognized permission mode", () => {
  const w = fixture();
  for (const mode of [{ missingPermissionMode: true }, { permissionMode: "unknown" }, { permissionMode: "bypassPermissions" },
    { callbackPermissionMode: "unknown" }]) {
    w.setMode(mode);
    const result = w.execute();
    assert.equal(result.launched, false, JSON.stringify(mode));
    assert.match(result.reason, /permission mode/i);
    assert.equal(fs.existsSync(path.join(w.dir, "work.txt")), false);
    assert.deepEqual(fs.readdirSync(w.tmp), []);
  }
});

test("scorer gets its four effective tools and rejects a broader pool, custom mappings or a native advisor", () => {
  const restricted = { score: { minRigor: "standard" }, agents: { restricted: true } };
  const w = fixture("10x", restricted, { scorerCall: true });
  assert.equal(w.action.agent, `${pluginName}:score`);
  assert.equal(w.execute().completed, true);
  w.setMode({ extraTool: true });
  assert.equal(w.execute().launched, false);
  for (const policy of [{ agents: { restricted: true, steps: { plan: "custom:step" } } },
    { advisor: { enabled: true, templates: ["plan"] } }]) {
    const other = fixture("10x", policy);
    assert.match(other.execute().reason, /agent mapping or native advisor/);
    assert.equal(fs.existsSync(path.join(other.dir, "args.json")), false);
  }
});

test("a discovered skill without its invocation tool refuses the work turn", () => {
  const w = fixture("10x", {}, { missingTool: "Skill" });
  const result = w.execute();
  assert.equal(result.launched, false);
  assert.match(result.reason, /required effective tools/);
  assert.equal(fs.existsSync(path.join(w.dir, "work.txt")), false);
  assert.deepEqual(fs.readdirSync(w.tmp), []);
});

test("headless preflight checks the delegation tool for the selected review and framing skills", () => {
  for (const skill of ["10x-frame", "10x-plan-review", "10x-impl-review"]) {
    const w = fixture("10x", { steps: { plan: { skill } } }, { skill, missingTool: "Agent" });
    const result = w.execute();
    assert.equal(result.launched, false, skill);
    assert.match(result.reason, /delegation tool/);
    assert.equal(fs.existsSync(path.join(w.dir, "work.txt")), false);
    assert.deepEqual(fs.readdirSync(w.tmp), []);
  }
});

test("headless manual verification refuses either native advisor opt-in before spawning Claude", () => {
  for (const template of ["manual-verify", "manual-verify-headless"]) {
    const w = fixture("10x", { manualVerify: { minRigor: "lean" }, advisor: { enabled: true, templates: [template] } });
    writePlan(w.p, planText({ done: 1 }));
    writeReview(w.p, "plan-review", { verdict: "SOUND" });
    writeLog(w.p, [entry(1, "plan"), entry(2, "plan-review"), entry(3, "implement")]);
    const action = w.call(["next", w.p.id]).json;
    assert.equal(action.step, "manual-verify");
    const pending = readLogEntries(w.p).at(-1);
    assert.equal(pending.template, "manual-verify-headless");
    assert.equal(pending.advisor, true);
    const result = w.execute(action);
    assert.equal(result.launched, false);
    assert.match(result.reason, /native advisor requirement/);
    assert.equal(fs.existsSync(path.join(w.dir, "args.json")), false);
  }
});

test("mapped research requires a delegation tool while ordinary research can run inline", () => {
  for (const template of ["research", "research-with-map"]) {
    const gate = { minRigor: "standard", template };
    const w = fixture("10x", { preplan: { gates: { research: gate } } }, { skill: "10x-research", missingTool: "Agent" });
    assert.equal(readLogEntries(w.p).at(-1).template, template);
    const result = w.execute();
    assert.equal(result.launched, template === "research", result.reason);
    if (template === "research") assert.equal(result.completed, true, result.reason);
    else assert.match(result.reason, /delegation tool/);
    assert.equal(fs.existsSync(path.join(w.dir, "work.txt")), result.launched);
    assert.deepEqual(fs.readdirSync(w.tmp), []);
  }
});

test("executor preflight requires the skill stored with the actual pending template", () => {
  for (const executor of ["tdd","e2e"]) {
    const w = fixture();
    const log = readLogEntries(w.p);
    const pending = log.at(-1);
    Object.assign(pending, { step: "implement", template: "implement-" + executor, skill: "10x-" + executor });
    writeLog(w.p, log);
    const action = { ...w.action, step: "implement" };
    const mismatch = w.execute(action);
    assert.equal(mismatch.launched, false);
    assert.match(mismatch.reason, new RegExp("10x-" + executor));
    w.setMode({ skill: pending.skill });
    const ok = w.execute(action);
    assert.equal(ok.completed, true, ok.reason);
  }
});

test("unmatched lifecycle before work, missing leaf collection and conflicting output retain native ownership", () => {
  for (const mode of [{ earlyLeaf: true }, { earlyLeaf: "other-hook" }, { leaf: true, uncollected: true }, { leaf: true, earlyStop: true }, { mismatch: true },
    { toolAfterStop: true }, { readFinishesAfter: "stop" }, { readFinishesAfter: "terminal" }, { trailingAssistant: true },
    { assistantAfterStop: "work" }, { assistantAfterStop: "work", terminal: { subtype: "error_max_turns", is_error: true } },
    { terminal: {} }, { terminal: { subtype: "success" } }, { terminal: { subtype: "success", is_error: "false" } },
    { terminal: { subtype: "error_max_turns", is_error: false } },
    { terminal: { subtype: "interrupted", is_error: true } }]) {
    const w = fixture("10x", {}, mode);
    const result = w.execute();
    assert.equal(result.completed, false);
    assert.equal(result.launched, !mode.earlyLeaf);
    if (mode.earlyLeaf) assert.equal(fs.existsSync(path.join(w.dir, "work.txt")), false);
    assert.match(result.reason, /^Execution suspended: native ownership unresolved .*Claude session/);
    if (mode.readFinishesAfter === "terminal") assert.match(result.reason, /tool completion after its terminal event/);
    const file = path.join(w.tmp, fs.readdirSync(w.tmp).find(name => name.endsWith(".lock")));
    const owner = JSON.parse(fs.readFileSync(file));
    assert.equal(owner.native.host, "claude");
    assert.match(owner.native.claudeSessionId, /^[a-f\d-]{36}$/);
    // The preceding reader checks the presence of "native" before PID/group liveness.
    assert.ok(Object.hasOwn(owner, "native"));
    fs.writeFileSync(file, JSON.stringify({ ...owner, pid: 2147483000, childPid: 2147483001 }));
    assert.match(w.call(["next", w.p.id]).json.reason, /native ownership unresolved/);
    assert.equal(w.execute().launched, false);
  }
});

test("cancelling guarded work suspends before intake or relaunch", async () => {
  const w = fixture("10x", {}, { hold: true });
  const child = spawn(process.execPath, [runner, w.p.id], { cwd: w.p.root, env: w.env, stdio: ["pipe","pipe","pipe"] });
  const closed = once(child, "close");
  let stdout = "";
  child.stdout.on("data", chunk => stdout += chunk);
  child.stderr.resume();
  child.stdin.end(JSON.stringify(w.action));
  try {
    await waitForFile(path.join(w.dir, "work.txt"));
    child.kill("SIGTERM");
    await closed;
    const result = JSON.parse(stdout);
    assert.match(result.reason, /Execution suspended.*cancelled/);
    assert.equal(result.result, null);
    assert.match(w.call(["next", w.p.id]).json.reason, /native ownership unresolved/);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    await closed;
  }
});
