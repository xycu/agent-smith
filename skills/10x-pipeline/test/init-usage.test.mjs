import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { CAPTURE_LIMITS, captureFile } from "../../../shared/scripts/claude-capture-data.mjs";
import {
  claudeEnv, cleanupAll, entry, readLogEntries, run, seedRun, writeMetaFile, writeResult,
} from "../../../shared/test/helpers.mjs";
import { makeProject } from "./fixture.mjs";
import {
  OFF, UNAVAILABLE, HEADLESS, TRANSCRIPT, TELEMETRY, WRONG_VERSION, PRIVATE, PIN, fakeCodex, init,
  expectCalls, capture, GATE, haltInit,
} from "../../../shared/test/init-usage-cases.mjs";

after(cleanupAll);
const UNKNOWN_VERSION = /Could not check Codex token capture readiness/;

test("native launcher probe rejects bad prerequisites without reading the capture records", () => {
  const cases = [
    ["invalid binding", ({ binding }) => fs.writeFileSync(binding, PRIVATE)],
    ["expired binding", ({ binding }) => {
      const data = JSON.parse(fs.readFileSync(binding, "utf8"));
      data.process.createdAt = new Date(Date.now() - CAPTURE_LIMITS.lifetimeMs - 1000).toISOString();
      fs.writeFileSync(binding, JSON.stringify(data));
    }],
    ["unsupported binding", ({ binding }) => {
      const data = JSON.parse(fs.readFileSync(binding, "utf8"));
      fs.writeFileSync(binding, JSON.stringify({ ...data, hostVersion: "0.0.0" }));
    }],
    ["failure marker", ({ root }) => fs.writeFileSync(captureFile(root, "failure"), PRIVATE, { mode: 0o600 })],
    ["missing hooks", ({ native }) => fs.unlinkSync(native)],
    ["missing OTLP", ({ telemetry }) => fs.unlinkSync(telemetry)],
    ["public mode", ({ native }) => fs.chmodSync(native, 0o644)],
    ["hard link", ({ root, telemetry }) => fs.linkSync(telemetry, path.join(root, "another-otel"))],
    ["symbolic link", ({ native, telemetry }) => {
      fs.unlinkSync(native);
      fs.symlinkSync(telemetry, native);
    }],
    ["over the limit", ({ telemetry }) => fs.truncateSync(telemetry, CAPTURE_LIMITS.telemetryBytes + 1)],
  ];
  for (const [label, damage] of cases) {
    const project = makeProject({ policy: TELEMETRY });
    const fake = fakeCodex(project);
    const sources = capture(project);
    damage(sources);
    const { warning } = init(project, { ...fake.env, [claudeEnv.capture]: sources.root });
    assert.match(warning, UNAVAILABLE, label);
    expectCalls(project, fake);
  }
  const project = makeProject({ policy: TELEMETRY });
  const fake = fakeCodex(project);
  const { root, native, telemetry } = capture(project);
  for (const file of [native, telemetry]) fs.writeFileSync(file, PRIVATE);
  assert.equal(init(project, { ...fake.env, [claudeEnv.capture]: root }).warning, "");
  writeResult(project, { status: "orchestrator-error", note: "no child started" });
  assert.match(init(project, { ...fake.env, [claudeEnv.capture]: root, [claudeEnv.session]: "headless" }).warning, OFF);
});

function preload(project, source) {
  const script = path.join(project.base, "fixture.mjs");
  fs.writeFileSync(script, "import fs from \"node:fs\";\n" + source);
  return { NODE_OPTIONS: "--import=" + pathToFileURL(script).href };
}

test("native probe opens both sources safely and permits live append growth", () => {
  for (const mode of ["unreadable hooks", "unreadable OTLP", "growth", "replaced", "failure during probe"]) {
    const project = makeProject({ policy: TELEMETRY });
    const fake = fakeCodex(project);
    const { root, native, telemetry } = capture(project);
    const target = mode === "unreadable hooks" ? native : telemetry;
    const hooks = preload(project, `
const open = fs.openSync;
const native = ${JSON.stringify(native)};
const telemetry = ${JSON.stringify(telemetry)};
const mode = ${JSON.stringify(mode)};
fs.openSync = (file, flags, ...args) => {
  if (file === native || file === telemetry) {
    const required = fs.constants.O_NONBLOCK | fs.constants.O_NOFOLLOW;
    if ((flags & required) !== required) throw new Error("unsafe probe open");
    if (mode.startsWith("unreadable") && file === ${JSON.stringify(target)}) {
      throw Object.assign(new Error("fixture EACCES"), { code: "EACCES" });
    }
    if (mode === "growth") {
      const writer = open(file, "a");
      try { fs.writeSync(writer, ${JSON.stringify(PRIVATE)}); } finally { fs.closeSync(writer); }
    }
    if (mode === "replaced" && file === telemetry) {
      const fd = open(file, flags, ...args);
      fs.renameSync(file, file + ".old");
      fs.closeSync(open(file, "wx", 0o600));
      return fd;
    }
    if (mode === "failure during probe" && file === telemetry) {
      fs.closeSync(open(${JSON.stringify(captureFile(root, "failure"))}, "wx", 0o600));
    }
  }
  return open(file, flags, ...args);
};
`);
    const { warning } = init(project, { ...fake.env, ...hooks, [claudeEnv.capture]: root });
    if (mode === "growth") {
      assert.equal(warning, "");
      assert.equal(fs.readFileSync(native, "utf8"), PRIVATE);
      assert.equal(fs.readFileSync(telemetry, "utf8"), PRIVATE);
    } else {
      assert.match(warning, UNAVAILABLE, mode);
    }
  }
});

test("Codex startup accepts the floor and later releases on either host and keeps probing model-free", () => {
  for (const [host, stdout] of [["claude", PIN + "\r\n"], ["codex", PIN + "\r\n"], ["codex", "codex-cli 0.171.0\n"], ["claude", "codex-cli 1.0.0\n"]]) {
    const project = makeProject();
    const fake = fakeCodex(project, { stdout });
    const { action, warning } = init(project, fake.env, ["--host", host, "--provider-mode", "codex"]);
    assert.equal(action.provider, "openai");
    assert.equal(warning, "");
    expectCalls(project, fake, "sandbox", "--version");
    assert.deepEqual(fs.readdirSync(fake.home), ["calls.jsonl"], "a fresh Codex home needs no rollout data");
  }
});

test("Codex startup distinguishes known mismatches from failures and hides command output", () => {
  const cases = [
    [{ stdout: PIN + "-beta\n" }, WRONG_VERSION],
    [{ stdout: "codex-cli 0.168.9\n" }, WRONG_VERSION],
    [{ stdout: PRIVATE + "\n" + PIN + "\n" }, UNKNOWN_VERSION],
    [{ stdout: PIN + "\n\n" }, UNKNOWN_VERSION],
    [{ stdout: "codex-cli 00.169.0\n" }, UNKNOWN_VERSION],
    [{ status: 1, stderr: PRIVATE }, UNKNOWN_VERSION],
    [{ timeout: true }, UNKNOWN_VERSION],
    [{ stdout: PIN + "\n" + PRIVATE.repeat(3000) }, UNKNOWN_VERSION],
  ];
  for (const [config, expected] of cases) {
    const project = makeProject();
    const fake = fakeCodex(project, config);
    const { warning } = init(project, fake.env, ["--host", "codex"]);
    assert.match(warning, expected);
    assert.ok(warning.includes(PIN));
    assert.doesNotMatch(warning, /Native Claude|duration only/);
    expectCalls(project, fake, "sandbox", "--version");
  }
  const project = makeProject();
  const fake = fakeCodex(project);
  const { warning } = init(project, { ...fake.env, PATH: path.join(project.base, "missing") }, ["--host", "codex"]);
  assert.match(warning, UNKNOWN_VERSION);
  expectCalls(project, fake);
});

test("legacy provider arrays check each assigned transport once", () => {
  const { ladder } = JSON.parse(fs.readFileSync(new URL("../../../shared/policy.json", import.meta.url), "utf8"));
  ladder.at(-1).provider = "openai";
  const project = makeProject({ policy: { ladder } });
  writeMetaFile(project, { host: "claude" });
  const fake = fakeCodex(project, { stdout: "codex-cli 0.168.9" });
  const { action, warning } = init(project, fake.env);
  assert.deepEqual(action.providersByStep.plan, ["claude", "openai"]);
  assert.match(warning, TRANSCRIPT);
  assert.match(warning, WRONG_VERSION);
  expectCalls(project, fake, "sandbox", "--version");
});

test("neutral replay checks usage only for its saved dispatch while permission selection stays independent", () => {
  for (const provider of ["claude", "openai"]) {
    const project = makeProject();
    const fake = fakeCodex(project, { stdout: "codex-cli 0.168.9" });
    const otherMode = provider === "claude" ? "codex" : "claude";
    seedRun(project, [entry(1, "plan", {
      provider, model: "saved-model", effort: "high", profile: null, result: undefined, pendingPrompt: "saved prompt",
    })], { host: otherMode, providerMode: otherMode });
    writeResult(project, { status: "orchestrator-error", note: "no child started" });
    const { action, warning } = init(project, fake.env);
    assert.equal(action.provider, provider);
    assert.equal(action.providerMode, otherMode);
    assert.equal(action.neutralRetry.count, 1);
    if (provider === "claude") {
      assert.match(warning, HEADLESS);
      assert.doesNotMatch(warning, /Codex CLI version|readiness/);
      expectCalls(project, fake, "sandbox");
    } else {
      assert.match(warning, WRONG_VERSION);
      assert.doesNotMatch(warning, /Native Claude|duration only/);
      expectCalls(project, fake, "sandbox", "--version");
    }
  }
});

test("failure to write advisory stderr leaves the init action and exit status intact", () => {
  const project = makeProject();
  const fake = fakeCodex(project);
  const hooks = preload(project, `
const write = fs.writeSync;
fs.writeSync = (fd, ...args) => {
  if (fd === 2) throw Object.assign(new Error("closed stderr"), { code: "EPIPE" });
  return write(fd, ...args);
};
`);
  const { warning } = init(project, { ...fake.env, ...hooks });
  assert.equal(warning, "");
});

test("the capture gate never halts for a Codex host, a headless Claude child or a Codex-only provider mode", () => {
  const project = makeProject({ policy: GATE });
  const fake = fakeCodex(project);
  assert.match(init(project, fake.env, ["--host", "codex", "--provider-mode", "split"]).warning, HEADLESS);
  const headless = makeProject({ policy: GATE });
  assert.match(init(headless, { ...fakeCodex(headless).env, [claudeEnv.session]: "headless" }).warning, OFF);
  const codexOnly = makeProject({ policy: GATE });
  const old = fakeCodex(codexOnly, { stdout: "codex-cli 0.168.9" });
  const { warning } = init(codexOnly, old.env, ["--provider-mode", "codex"]);
  assert.match(warning, WRONG_VERSION);
  assert.doesNotMatch(warning, /Native Claude/);
});

test("the capture gate follows the saved dispatch of a neutral replay", () => {
  for (const provider of ["claude", "openai"]) {
    const project = makeProject({ policy: GATE });
    const fake = fakeCodex(project, { stdout: "codex-cli 0.168.9" });
    seedRun(project, [entry(1, "plan", {
      provider, model: "saved-model", effort: "high", profile: null, result: undefined, pendingPrompt: "saved prompt",
    })], { host: "claude", providerMode: "claude" });
    writeResult(project, { status: "orchestrator-error", note: "no child started" });
    if (provider === "claude") assert.match(haltInit(project, fake.env), OFF);
    else assert.match(init(project, fake.env).warning, WRONG_VERSION);
  }
});

test("a missing optional collector leaves native intake routable and records the selected source", () => {
  const project = makeProject();
  const fake = fakeCodex(project);
  const hooks = preload(project, `
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, next) {
  if (specifier === "./claude-usage.mjs") throw new Error("optional adapter unavailable");
  return next(specifier, context);
} });
`);
  const env = { ...fake.env, ...hooks, CLAUDE_CODE_SESSION_ID: "session" };
  init(project, env);
  writeResult(project, { status: "failed", note: "source unavailable", usage: { totalTokens: 777 } });
  assert.equal(run(project, ["next", project.id, "--agent-id=step-agent"], { env }).json.action, "run");
  const row = readLogEntries(project).find(row => row.result);
  assert.equal(row.result.status, "failed");
  assert.equal(row.usageEvidence.source, "claude-transcript");
  assert.equal(row.usageEvidence.reason, "missing-source");
  assert.equal(row.usage, undefined);
});

test("both headless Claude and OpenAI on a Claude host keep their runner envelope through split intake", () => {
  for (const host of ["claude", "codex"]) {
    const project = makeProject();
    const fake = fakeCodex(project);
    const { action } = init(project, fake.env, ["--host", host, "--provider-mode", "split"]);
    assert.equal(action.provider, host === "codex" ? "claude" : "openai");
    assert.equal(readLogEntries(project).at(-1).pendingCapture, undefined);
    const source = host === "codex" ? "claude-native" : "codex-rollout";
    writeResult(project, { status: "failed", usage: { durationMs: 42 },
      usageEvidence: { schemaVersion: 1, status: "unavailable", scope: "step-tree", hostVersion: "unknown",
        source, reason: "incomplete-capture" } });
    assert.equal(run(project, ["next", project.id, "--agent-id=ignored"], { env: fake.env }).json.action, "run");
    const row = readLogEntries(project).find(row => row.result);
    assert.deepEqual(row.usage, { durationMs: 42 });
    assert.equal(row.usageEvidence.source, source);
    assert.equal(row.usageEvidence.reason, "incomplete-capture");
  }
});
