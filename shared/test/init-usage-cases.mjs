import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CAPTURE_ENV, CLAUDE_CAPTURE_MIN_VERSION, captureFile } from "../scripts/claude-capture-data.mjs";
import { CODEX_USAGE_FLOOR } from "../scripts/codex-usage.mjs";
import { gitEnv, run } from "./helpers.mjs";

export const WARNING = /^Warning: Usage capture preflight\./;
export const SETUP = /docs\/REFERENCE\.md#accounting-activation-and-rollback/;
export const OFF = /Native Claude token capture is off.*fresh Claude session.*launcher/;
export const UNAVAILABLE = /Native Claude launcher capture is unavailable.*relaunch/;
export const HEADLESS = /Headless Claude on Codex records duration only.*Claude-hosted run.*saved provider mode/;
export const TRANSCRIPT = /Native Claude transcript capture is unavailable.*readable current session transcript/;
export const TELEMETRY = { claudeCapture: { mode: "telemetry", require: false } };
export const WRONG_VERSION = /Codex CLI version is unsupported for verified token capture/;
export const PRIVATE = "private-fixture-details";
export const PIN = "codex-cli " + CODEX_USAGE_FLOOR;
export const PERMISSION_MESSAGE = 'Error: default_permissions refers to undefined profile `fixture`\n';

export function fakeCodex(project, config = {}) {
  const bin = path.join(project.base, "fake bin");
  const home = path.join(project.base, "codex-home");
  const executable = path.join(bin, "codex");
  const log = path.join(home, "calls.jsonl");
  fs.mkdirSync(bin);
  fs.mkdirSync(home);
  fs.writeFileSync(executable, `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
const config = ${JSON.stringify(config)};
const version = args.length === 1 && args[0] === "--version";
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({
  args,
  cwd: process.cwd(),
  scrubbed: !Object.keys(process.env).some(name => /^(GH|GITHUB)_([A-Z0-9]+_)*TOKEN$/i.test(name)),
  keep: process.env.CODEX_TEST_KEEP,
  closedStdin: version ? fs.readFileSync(0).length === 0 : undefined,
}) + "\\n");
if (version) {
  if (config.timeout) setInterval(() => {}, 1000);
  process.stdout.write(config.stdout ?? ${JSON.stringify(PIN + "\n")});
  process.stderr.write(config.stderr ?? "");
  process.exitCode = config.status ?? 0;
} else if (args[0] === "sandbox" && config.permissionWarning) {
  process.stderr.write(${JSON.stringify(PERMISSION_MESSAGE)});
  process.exitCode = 1;
} else if (args[0] !== "sandbox") {
  process.exitCode = 99;
}
`, { mode: 0o700 });
  const env = {
    ...gitEnv(project),
    PATH: bin + path.delimiter + process.env.PATH,
    CODEX_HOME: home,
    CLAUDE_CODE_SESSION_ID: "",
    CLAUDE_CONFIG_DIR: path.join(project.base, "claude-home"),
    [CAPTURE_ENV]: "",
    AGENT_SMITH_CLAUDE_SESSION: "",
    GH_TOKEN: "fixture-only",
    GITHUB_ENTERPRISE_TOKEN: "fixture-only",
    CODEX_TEST_KEEP: "retained",
  };
  return {
    env,
    home,
    calls() { return fs.existsSync(log) ? fs.readFileSync(log, "utf8").trimEnd().split("\n").map(JSON.parse) : []; },
  };
}

export function init(project, env, flags = []) {
  const result = run(project, ["init", project.id, "--chain", project.chain ?? "10x", "--goal", "fix typo", ...flags], { env });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(JSON.parse(result.stdout).action, "run", result.stdout);
  const warnings = result.stderr.split("\n").filter(line => WARNING.test(line));
  assert.ok(warnings.length <= 1, result.stderr);
  for (const warning of warnings) {
    assert.match(warning, SETUP);
    assert.ok(warning.length < 1024, warning);
    assert.ok(!warning.includes(project.base), warning);
    assert.ok(!warning.includes(PRIVATE), warning);
  }
  return { action: result.json, stderr: result.stderr, warning: warnings[0] ?? "" };
}

export function expectCalls(project, fake, ...commands) {
  assert.deepEqual(fake.calls(), commands.map(command => ({
    args: command === "sandbox" ? ["sandbox", "--", process.execPath, "-e", ""] : ["--version"],
    cwd: project.root,
    scrubbed: true,
    keep: "retained",
    ...(command === "--version" ? { closedStdin: true } : {}),
  })));
}

export function capture(project, over = {}) {
  const root = path.join(project.base, PRIVATE);
  fs.mkdirSync(root, { mode: 0o700 });
  const binding = captureFile(root, "binding");
  const native = captureFile(root, "native");
  const telemetry = captureFile(root, "telemetry");
  fs.writeFileSync(binding, JSON.stringify({
    sessionId: "00112233-4455-6677-8899-aabbccddeeff",
    process: { pid: process.pid, createdAt: new Date().toISOString() },
    hostVersion: CLAUDE_CAPTURE_MIN_VERSION,
    endpoint: "http://127.0.0.1:12345/" + "f".repeat(48) + "/v1/logs",
    transcriptRoot: path.join(project.base, "transcripts"),
    ...over,
  }), { mode: 0o600 });
  for (const file of [native, telemetry]) fs.writeFileSync(file, "", { mode: 0o600 });
  return { root, binding, native, telemetry };
}

// ---- claudeCapture.require: the default-on halt ------------------------------------

export const GATE = { claudeCapture: { mode: "telemetry", require: true } };

export function haltInit(project, env, flags = []) {
  const result = run(project, ["init", project.id, "--chain", project.chain ?? "10x", "--goal", "fix typo", ...flags], { env });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(result.json.action, "halt", result.stdout);
  return result.json.reason;
}
