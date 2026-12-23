import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CAPTURE_ENV } from "../scripts/claude-capture-data.mjs";
import { cleanupAll, pluginName, readLogEntries, writeLog, writeOverride, writeResult } from "./helpers.mjs";
import { chains } from "./chains.mjs";
import {
  OFF, UNAVAILABLE, HEADLESS, TRANSCRIPT, TELEMETRY, WRONG_VERSION, PRIVATE, PIN, fakeCodex, init,
  expectCalls, capture, GATE, haltInit,
} from "./init-usage-cases.mjs";

after(cleanupAll);

for (const { id: chain, makeProject: make } of chains) {
  test(chain + " telemetry init warns without capture and rechecks empty launcher files on resume", () => {
    const project = { ...make({ policy: TELEMETRY }), chain };
    const fake = fakeCodex(project);
    const first = init(project, fake.env);
    assert.match(first.warning, OFF);
    assert.doesNotMatch(first.warning, /Codex|duration only/);
    assert.deepEqual(readLogEntries(project).at(-1).pendingCapture, { checkpoint: null });

    const { root } = capture(project);
    writeResult(project, { status: "orchestrator-error", note: "no child started" });
    const resumed = init(project, { ...fake.env, [CAPTURE_ENV]: root });
    assert.equal(resumed.warning, "");
    assert.deepEqual(resumed.action, { ...first.action, neutralRetry: { count: 1, cap: 2 } });
    assert.deepEqual(readLogEntries(project).at(-1).pendingCapture, {
      checkpoint: { sessionId: "00112233-4455-6677-8899-aabbccddeeff", offset: 0 },
    });
    expectCalls(project, fake);
  });

  test(chain + " split init combines usage guidance without hiding permission diagnostics", () => {
    for (const host of ["claude", "codex"]) {
      const project = { ...make(), chain };
      const fake = fakeCodex(project, { stdout: "codex-cli 12.34.56-beta.1+build\n", permissionWarning: true });
      const launcher = host === "codex" ? capture(project).root : "";
      const { stderr, warning } = init(project, { ...fake.env, [CAPTURE_ENV]: launcher }, ["--host", host, "--provider-mode", "split"]);
      assert.match(stderr, /^Warning: Codex could not resolve its default_permissions profile/m);
      assert.match(warning, host === "codex" ? HEADLESS : TRANSCRIPT);
      assert.match(warning, WRONG_VERSION);
      assert.ok(warning.includes(PIN));
      assert.doesNotMatch(warning, /12\.34\.56/);
      expectCalls(project, fake, "sandbox", "--version");
    }
  });
}

function nothingStored(project) {
  for (const name of ["run.jsonl", "meta.json"]) assert.ok(!fs.existsSync(path.join(project.agentDir, name)), name);
}

for (const { id: chain, makeProject: make, skill } of chains) {
  test(chain + " defaults to the readable session transcript and replays its saved source after policy edits", () => {
    const project = { ...make({ policy: { claudeCapture: { require: true } } }), chain };
    const fake = fakeCodex(project);
    const env = { ...fake.env, CLAUDE_CODE_SESSION_ID: "session" };
    assert.match(haltInit(project, env), TRANSCRIPT);
    nothingStored(project);
    const dir = path.join(env.CLAUDE_CONFIG_DIR, "projects", "original-checkout");
    fs.mkdirSync(dir, { recursive: true });
    const main = path.join(dir, "session.jsonl");
    fs.writeFileSync(main, "");
    const first = init(project, env);
    assert.equal(first.warning, "");
    assert.equal(first.action.claudeCaptureMode, "transcript");
    const log = readLogEntries(project);
    assert.equal(log.at(-1).claudeCaptureMode, "transcript");
    assert.deepEqual(log.at(-1).pendingCapture, { sessionId: "session" });
    writeOverride(project, GATE);
    writeResult(project, { status: "orchestrator-error", note: "no child started" });
    assert.equal(init(project, env).action.claudeCaptureMode, "transcript");

    // A native step from before the mode field was introduced keeps its launcher requirement.
    const old = readLogEntries(project);
    delete old.at(-1).claudeCaptureMode;
    delete old.at(-1).pendingCapture;
    writeLog(project, old);
    writeOverride(project, { claudeCapture: { require: true } });
    writeResult(project, { status: "orchestrator-error", note: "no child started" });
    assert.match(haltInit(project, env), OFF);
    const replay = init(project, { ...env, [CAPTURE_ENV]: capture(project).root });
    assert.equal(replay.action.claudeCaptureMode, "telemetry");
    assert.equal(replay.warning, "");
    assert.equal(readLogEntries(project).at(-1).pendingCapture.checkpoint.offset, 0);

    const optOut = { ...make(), chain };
    const advisory = init(optOut, fakeCodex(optOut).env);
    assert.match(advisory.warning, TRANSCRIPT);
    assert.equal(advisory.action.claudeCaptureMode, "transcript");
  });

  test(chain + " init halts on a native Claude host without ready capture and resumes from a launcher session", () => {
    for (const [label, damage, wording] of [
      ["off", null, OFF], ["unusable", ({ binding }) => fs.writeFileSync(binding, PRIVATE), UNAVAILABLE],
    ]) {
      const project = { ...make({ policy: GATE }), chain };
      const fake = fakeCodex(project);
      const sources = capture(project);
      damage?.(sources);
      const reason = haltInit(project, { ...fake.env, [CAPTURE_ENV]: damage ? sources.root : "" });
      assert.match(reason, wording, label);
      assert.match(reason, /node "\/[^"]+\/scripts\/claude-capture\.mjs"/, label);
      assert.match(reason, /outside Claude Code/, label);
      assert.ok(reason.includes(`/${pluginName}:${skill} ${project.id} again in that session with the same flags`), label);
      assert.ok(reason.includes('{ "claudeCapture": { "require": false } } in context/foundation/agent-smith-policy.json'), label);
      assert.match(reason, /Nothing was written\.$/, label);
      nothingStored(project);
    }
  });

  test(chain + " init runs without a warning once capture is ready, and keeps the advisory with the opt-out", () => {
    const project = { ...make({ policy: GATE }), chain };
    const fake = fakeCodex(project);
    assert.match(haltInit(project, fake.env), OFF);
    const { root } = capture(project);
    const resumed = init(project, { ...fake.env, [CAPTURE_ENV]: root });
    assert.equal(resumed.warning, "");
    const optOut = { ...make({ policy: TELEMETRY }), chain };
    assert.match(init(optOut, fakeCodex(optOut).env).warning, OFF);
  });
}
