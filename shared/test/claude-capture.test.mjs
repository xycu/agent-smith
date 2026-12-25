import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { once } from "node:events";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { CAPTURE_LIMITS, claudeCaptureSupported } from "../scripts/claude-capture-data.mjs";
import { claudeEnv, cleanupAll, scratch } from "./helpers.mjs";
import { claudeUsageFixture } from "./claude-helpers.mjs";

after(cleanupAll);
const launcher = fileURLToPath(new URL("../scripts/claude-capture.mjs", import.meta.url));
const hook = fileURLToPath(new URL("../scripts/claude-capture-hook.mjs", import.meta.url));
const collector = fileURLToPath(new URL("../scripts/claude-usage.mjs", import.meta.url));
const pluginRoot = fs.realpathSync(fileURLToPath(new URL("../../", import.meta.url)));

function launcherFixture(source = "", version = "2.1.311") {
  const project = scratch();
  const config = path.join(project.root, "config");
  const temp = path.join(project.root, "temp");
  const bin = path.join(project.root, "bin");
  for (const dir of [config, temp, bin]) fs.mkdirSync(dir);
  const executable = path.join(bin, "claude");
  fs.writeFileSync(executable, `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const root = process.env.${claudeEnv.capture};
if (process.argv[2] === "--version") {
  console.log(${JSON.stringify(version + " (Claude Code)")});
} else {
  (async () => { ${source} })().catch(error => { console.error(error); process.exitCode = 1; });
}
`, { mode: 0o700 });
  const env = { PATH: [bin, path.dirname(process.execPath), "/usr/bin", "/bin"].join(path.delimiter),
    CLAUDE_CONFIG_DIR: config, TMPDIR: temp };
  const launch = (args = [], overrides = {}) => spawnSync(process.execPath, [launcher, ...args], {
    cwd: project.root, env: { ...env, ...overrides }, encoding: "utf8", timeout: 15000,
  });
  return { project, config, temp, env, launch };
}

test("ordinary Claude hooks exit with stdin open and leave no capture or guard receipt", async (t) => {
  const child = spawn(process.execPath, [hook], { env: {}, stdio: ["pipe", "pipe", "pipe"] });
  t.after(() => child.kill("SIGKILL"));
  let output = "";
  child.stdout.on("data", bytes => { output += bytes; });
  child.stderr.on("data", bytes => { output += bytes; });
  const closed = once(child, "close");
  const timer = setTimeout(() => child.kill("SIGKILL"), 3000);
  const [status, signal] = await closed;
  clearTimeout(timer);
  assert.equal(signal, null);
  assert.equal(status, 0);
  assert.equal(output, "");
});

test("capture registrations are separate and passive, while Bash and lifecycle guards still block on failure", () => {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(pluginRoot, "hooks/hooks.json"), "utf8"));
  const capture = group => group.hooks.some(item => item.command.endsWith('/claude-capture-hook.mjs"')
    && item.onFailure === "continue" && item.async === false);
  assert.ok(hooks.PreToolUse.some(group => group.matcher === "Agent" && capture(group)));
  assert.ok(hooks.PostToolUse.some(group => group.matcher === "Agent" && capture(group)));
  assert.ok(hooks.SubagentStop.some(capture));
  assert.ok(hooks.PreToolUse.find(group => group.matcher === "Bash").hooks.every(item => item.onFailure === "block"));
  for (const event of ["SessionStart", "Stop", "SubagentStart", "SubagentStop"]) {
    assert.ok(hooks[event].flatMap(group => group.hooks).some(item =>
      item.command.endsWith('/claude-hook.mjs"') && item.onFailure === "block"));
  }
});

test("fresh launcher binds private, minimized and bounded capture to one Claude process and loopback route", async () => {
  const f = launcherFixture(`
    const read = name => fs.readFileSync(path.join(root, name), "utf8");
    const binding = JSON.parse(read("binding.json"));
    assert.deepEqual(process.argv.slice(2), ["--plugin-dir", ${JSON.stringify(pluginRoot)}, "--session-id", binding.sessionId]);
    assert.equal(binding.process.pid, process.pid);
    assert.equal(process.env.OTEL_RESOURCE_ATTRIBUTES,
      "process.pid=" + process.pid + ",process.creation.time=" + binding.process.createdAt);
    assert.equal(binding.endpoint, process.env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT);
    assert.equal(binding.transcriptRoot, path.join(process.env.CLAUDE_CONFIG_DIR, "projects"));
    assert.equal(process.env.OTEL_METRICS_EXPORTER, "none");
    assert.equal(process.env.OTEL_TRACES_EXPORTER, "none");
    for (const [key, value] of Object.entries(process.env)) if (key.startsWith("OTEL_LOG_")) assert.equal(value, "0");
    assert.equal(fs.statSync(root).mode & 0o777, 0o700);
    for (const file of ["binding.json", "hooks.jsonl", "otel.jsonl"]) assert.equal(fs.statSync(path.join(root, file)).mode & 0o777, 0o600);
    const record = { hook_event_name: "PreToolUse", session_id: binding.sessionId,
      tool_name: "Agent", tool_use_id: "toolu_synthetic", tool_input: { prompt: "private-prompt", description: "private-description" } };
    const capture = (payload, overrides = {}) => {
      const result = spawnSync(process.execPath, [${JSON.stringify(hook)}], { encoding: "utf8", input: JSON.stringify(payload),
        env: { ...process.env, CLAUDE_PLUGIN_ROOT: ${JSON.stringify(pluginRoot)}, ...overrides } });
      assert.equal(result.status, 0);
      assert.equal(result.stdout + result.stderr, "");
    };
    capture({ ...record, session_id: "foreign-session" });
    capture(record, { ${claudeEnv.session}: "external-guarded-session" });
    assert.equal(read("hooks.jsonl"), "");
    capture(record);
    assert.ok(JSON.parse(read("hooks.jsonl")).promptHash);
    assert.doesNotMatch(read("hooks.jsonl"), /private-prompt|private-description/);
    const attr = (key, value) => ({ key, value: typeof value === "number" ? { intValue: value } : { stringValue: value } });
    const resource = { attributes: [attr("process.pid", process.pid), attr("process.creation.time", binding.process.createdAt),
      attr("private-resource", "private-value")] };
    const event = (name, sequence, details = []) => ({ body: { stringValue: "claude_code." + name },
      attributes: [attr("event.sequence", sequence), attr("session.id", binding.sessionId), ...details] });
    const events = [
      event("user_prompt", 0, [attr("prompt", "private-value")]),
      event("tool_result", 1, [attr("tool_name", "private-tool"), attr("tool_use_id", "toolu_other"), attr("full_command", "private-value")]),
    ];
    const batch = { resourceLogs: [{ resource, scopeLogs: [{ logRecords: events }] }] };
    const post = (body, endpoint = binding.endpoint) => fetch(endpoint, { method: "POST",
      headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(response => response.status);
    assert.equal(await post(batch, new URL("/v1/logs", binding.endpoint)), 404);
    resource.attributes[0] = attr("process.pid", process.pid + 1);
    assert.equal(await post(batch), 400);
    resource.attributes[0] = attr("process.pid", process.pid);
    events[0].attributes[1] = attr("session.id", "foreign-session");
    assert.equal(await post(batch), 400);
    events[0].attributes[1] = attr("session.id", binding.sessionId);
    assert.equal(read("otel.jsonl"), "");
    assert.equal(await post(batch), 200);
    const captured = read("otel.jsonl");
    const exported = JSON.parse(captured).resourceLogs[0].scopeLogs[0].logRecords;
    assert.deepEqual(exported.map(event => event.attributes.find(attr => attr.key === "event.sequence").value.intValue), [0, 1]);
    assert.doesNotMatch(captured, /private-value|private-tool|private-resource/);
    const oversized = await fetch(binding.endpoint, { method: "POST", headers: { "content-type": "application/json" },
      body: Buffer.alloc(${CAPTURE_LIMITS.bodyBytes + 1}) });
    assert.equal(oversized.status, 413);
    const overLimitChunks = async function* () {
      yield Buffer.alloc(${CAPTURE_LIMITS.bodyBytes});
      yield Buffer.from("1");
    };
    const chunked = await fetch(binding.endpoint, { method: "POST", headers: { "content-type": "application/json" },
      body: overLimitChunks(), duplex: "half" });
    assert.equal(chunked.status, 413);
    assert.equal(read("otel.jsonl"), captured, "oversized uploads leave no captured data");
    fs.truncateSync(path.join(root, "otel.jsonl"), ${CAPTURE_LIMITS.telemetryBytes});
    assert.equal(await post(batch), 503);
    assert.ok(fs.existsSync(path.join(root, "failed")));
    assert.equal(fs.statSync(path.join(root, "otel.jsonl")).size, ${CAPTURE_LIMITS.telemetryBytes});
    console.log(JSON.stringify({ root, endpoint: binding.endpoint, sessionId: binding.sessionId }));
  `);
  const sessions = [];
  for (let i = 0; i < 2; i++) {
    const result = f.launch();
    assert.equal(result.status, 0, result.stderr + result.error);
    const session = JSON.parse(result.stdout);
    assert.equal(fs.existsSync(session.root), false);
    await assert.rejects(fetch(session.endpoint));
    sessions.push(session);
  }
  assert.notEqual(sessions[0].sessionId, sessions[1].sessionId);
  assert.notEqual(sessions[0].root, sessions[1].root);
  assert.notEqual(sessions[0].endpoint, sessions[1].endpoint);
  assert.deepEqual(fs.readdirSync(f.temp), []);
});

test("conflicting telemetry settings, managed policy and unqualified versions fail before capture starts", () => {
  const f = launcherFixture();
  // Both modes, with valid print arguments, so the argument check cannot answer for an environment refusal.
  const refused = (fixture, pattern, overrides) => {
    for (const args of [[], ["-p", "/private-prompt"]]) {
      const result = fixture.launch(args, overrides);
      assert.equal(result.status, 2);
      assert.match(result.stderr, pattern);
      assert.doesNotMatch(result.stderr, /private/);
    }
  };
  refused(f, /Existing telemetry/, { OTEL_EXPORTER_OTLP_LOGS_ENDPOINT: "https://private-config.example" });
  refused(f, /Existing telemetry/, { CLAUDECODE: "1" });
  refused(f, /Existing telemetry/, { HTTPS_PROXY: "", HTTP_PROXY: "http://private-proxy.example" });
  const user = path.join(f.config, "settings.json");
  fs.writeFileSync(user, JSON.stringify({ env: { OTEL_LOG_RAW_API_BODIES: "file:private-value" } }));
  refused(f, /Existing telemetry/);
  fs.writeFileSync(user, JSON.stringify({ env: { HTTP_PROXY: "http://private-proxy.example" } }));
  refused(f, /Existing telemetry/);
  fs.unlinkSync(user);
  fs.writeFileSync(path.join(f.config, "remote-settings.json"), "{}");
  refused(f, /managed Claude policy/);
  assert.deepEqual(fs.readdirSync(f.temp), []);
  const other = launcherFixture("", "2.1.310");
  refused(other, /not qualified.*Claude Code 2\.1\.311 or later/);
  assert.equal(other.launch(["--versions"]).stdout.trim(), "2.1.311 or later");
  assert.deepEqual(fs.readdirSync(other.temp), []);
});

test("print mode accepts only harmless flags and one prompt, and refuses the rest before anything exists", () => {
  const prompt = "private prompt";
  const f = launcherFixture(`assert.deepEqual(process.argv.slice(6), ["-p", ${JSON.stringify(prompt)}]);`);
  // Control: the prompt the refusals reuse is accepted, so each refusal comes from the other argument.
  const accepted = f.launch(["-p", prompt]);
  assert.equal(accepted.status, 0, accepted.stderr);
  const rejected =[["-p"], ["--print"], ["-p", prompt, prompt], ["-p", "private-word"], ["--verbose", "-p", prompt],
    ["-p", "--model", "--settings", prompt], ["-p", "--model", "", prompt], ["-p", prompt, "--effort"],
    ["-p", "--settings=private-value", prompt], ["-p", "--", prompt], ["--resume"], ["--versions", "-p"],
    ...["--session-id", "--plugin-dir", "--plugin-url", "--settings", "--setting-sources", "--resume", "-r", "--continue", "-c",
      "--fork-session", "--from-pr", "--bare", "--safe-mode", "--no-session-persistence"].map(flag => ["-p", flag, prompt])];
  for (const args of rejected) {
    const result = f.launch(args);
    assert.equal(result.status, 2, args.join(" "));
    assert.match(result.stderr, /fresh interactive Claude session, or as -p /);
    assert.doesNotMatch(result.stderr, /private/);
  }
  assert.deepEqual(fs.readdirSync(f.temp), []);
});

test("headless launch passes the accepted arguments, keeps the exit status and yields verified native figures", () => {
  const usage = claudeUsageFixture();
  const data = JSON.stringify({ native: usage.native, events: usage.events,
    transcripts: [...usage.transcripts].map(([file, records]) => [path.basename(file, ".jsonl"), records]) });
  const args = ["--print", "--model", "sonnet", "/private-command", "--effort", "low", "--permission-mode", "auto",
    "--output-format", "stream-json", "--verbose"];
  const f = launcherFixture(`
    const binding = JSON.parse(fs.readFileSync(path.join(root, "binding.json"), "utf8"));
    assert.deepEqual(process.argv.slice(2),
      ["--plugin-dir", ${JSON.stringify(pluginRoot)}, "--session-id", binding.sessionId, ...${JSON.stringify(args)}]);
    assert.equal(binding.process.pid, process.pid);
    assert.equal(process.env.CLAUDE_CODE_ENABLE_TELEMETRY, "1");
    assert.equal(process.env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT, binding.endpoint);
    const run = (script, argv, input) => {
      const result = spawnSync(process.execPath, [script, ...argv], { encoding: "utf8", input,
        env: { ...process.env, CLAUDE_PLUGIN_ROOT: ${JSON.stringify(pluginRoot)} } });
      assert.equal(result.status, 0, result.stderr);
      return result.stdout;
    };
    const checkpoint = JSON.parse(run(${JSON.stringify(collector)}, ["checkpoint"]));
    const data = JSON.parse(${JSON.stringify(data)}.replaceAll("native-session", binding.sessionId));
    const directory = path.join(binding.transcriptRoot, "-fixture-project", binding.sessionId, "subagents");
    fs.mkdirSync(directory, { recursive: true });
    for (const [id, records] of data.transcripts) {
      fs.writeFileSync(path.join(directory, "agent-" + id + ".jsonl"), records.map(record => JSON.stringify(record) + "\\n").join(""));
    }
    for (const record of data.native) {
      if (record.agent_transcript_path) record.agent_transcript_path = path.join(directory, "agent-" + record.agent_id + ".jsonl");
      run(${JSON.stringify(hook)}, [], JSON.stringify(record));
    }
    const resource = { attributes: [{ key: "process.pid", value: { intValue: process.pid } },
      { key: "process.creation.time", value: { stringValue: binding.process.createdAt } }] };
    const posted = await fetch(binding.endpoint, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ resourceLogs: [{ resource, scopeLogs: [{ logRecords: data.events }] }] }) });
    assert.equal(posted.status, 200);
    process.stdout.write(run(${JSON.stringify(collector)}, [],
      JSON.stringify({ router: ${JSON.stringify(usage.descriptor.router)}, checkpoint })));
    process.exitCode = 7;
  `);
  const result = f.launch(args);
  assert.equal(result.status, 7, result.stderr + result.error);
  const { usage: figures, usageEvidence } = JSON.parse(result.stdout);
  assert.deepEqual([usageEvidence.status, usageEvidence.source, usageEvidence.scope, figures.totalTokens],
    ["verified", "claude-native", "step-tree", 151], result.stdout);
  assert.deepEqual(fs.readdirSync(f.temp), []);
});

test("a stale native append lock fails capture closed without blocking Agent execution", () => {
  const f = launcherFixture(`
    const binding = JSON.parse(fs.readFileSync(path.join(root, "binding.json"), "utf8"));
    fs.writeFileSync(path.join(root, "hooks.lock"), "", { mode: 0o600 });
    const result = spawnSync(process.execPath, [${JSON.stringify(hook)}], { encoding: "utf8",
      env: { ...process.env, CLAUDE_PLUGIN_ROOT: ${JSON.stringify(pluginRoot)} }, input: JSON.stringify({
        hook_event_name: "PreToolUse", session_id: binding.sessionId, tool_name: "Agent",
        tool_use_id: "synthetic-tool", tool_input: { prompt: "private-prompt", description: "synthetic-description" },
      }) });
    assert.equal(result.status, 0);
    assert.equal(result.stdout + result.stderr, "");
    assert.equal(fs.readFileSync(path.join(root, "hooks.jsonl"), "utf8"), "");
    assert.ok(fs.existsSync(path.join(root, "failed")));
  `);
  const result = f.launch();
  assert.equal(result.status, 0, result.stderr + result.error);
  assert.deepEqual(fs.readdirSync(f.temp), []);
});

test("launcher interruption settles the bound process and receiver before cleanup", async (t) => {
  const f = launcherFixture(`
    const binding = JSON.parse(fs.readFileSync(path.join(root, "binding.json"), "utf8"));
    console.log(JSON.stringify({ root, endpoint: binding.endpoint, pid: process.pid }));
    setInterval(() => {}, 1000);
  `);
  const child = spawn(process.execPath, [launcher], { cwd: f.project.root, env: f.env, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => child.kill("SIGKILL"));
  const closed = once(child, "close");
  const timer = setTimeout(() => child.kill("SIGTERM"), 10000);
  const ready = await Promise.race([once(child.stdout, "data").then(([bytes]) => JSON.parse(bytes)),
    closed.then(() => assert.fail("launcher settled before the fake child started"))]);
  assert.ok(fs.existsSync(ready.root));
  child.kill("SIGTERM");
  const [status, signal] = await closed;
  clearTimeout(timer);
  assert.equal(signal, null);
  assert.equal(status, 143);
  assert.throws(() => process.kill(ready.pid, 0), { code: "ESRCH" });
  assert.equal(fs.existsSync(ready.root), false);
  await assert.rejects(fetch(ready.endpoint));
});

test("the capture version floor accepts the floor and later releases only", () => {
  for (const version of ["2.1.311", "2.1.312", "2.1.323", "2.1.1000", "2.2.0", "3.0.0"]) assert.equal(claudeCaptureSupported(version), true, version);
  for (const version of ["2.1.310", "2.0.999", "1.99.99", "2.1", "2.1.311-beta", "v2.1.311", "", undefined, 2.1]) assert.equal(claudeCaptureSupported(version), false, String(version));
});
