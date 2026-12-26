import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { cleanupAll, pluginCopy, scratch } from "../../shared/test/helpers.mjs";
import { capture } from "../../shared/test/init-usage-cases.mjs";
import { fixture, runHooks } from "../../shared/test/claude-runner-cases.mjs";

after(cleanupAll);

const plugins = [
  { chain: "10x", name: "10x-orchestrate", prefix: "_10X_ORCHESTRATE" },
  { chain: "openspec", name: "openspec-orchestrate", prefix: "OPENSPEC_ORCHESTRATE" },
].map(info => ({ ...info, ...pluginCopy({ name: info.name, skills: [info.chain + "-orchestrate"] }) }));

for (const own of plugins) {
  const other = plugins.find(plugin => plugin !== own);
  const agent = own.name + ":step";
  const bash = { hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "git push" }, agent_type: agent };

  test(own.name + " guards its native step while the other plugin stays silent", () => {
    const input = { ...bash, agent_id: "step" };
    const [guard] = runHooks(own.root, input, {});
    assert.equal(guard.status, 0, guard.stderr);
    assert.equal(JSON.parse(guard.stdout).hookSpecificOutput.permissionDecision, "deny");
    const [foreign] = runHooks(other.root, input, {});
    assert.deepEqual([foreign.status, foreign.stdout, foreign.stderr], [0, "", ""]);
  });

  test(own.name + " alone writes headless receipts for its main session and leaves", () => {
    const session = "headless";
    const env = { [own.prefix + "_CLAUDE_SESSION"]: session, [own.prefix + "_CLAUDE_AGENT"]: agent };
    const events = [
      { hook_event_name: "SessionStart", source: "startup", cwd: process.cwd() },
      bash,
      { hook_event_name: "SubagentStart", agent_id: "leaf" },
      { ...bash, agent_id: "leaf" },
      { hook_event_name: "SubagentStop", agent_id: "leaf" },
      { hook_event_name: "Stop", last_assistant_message: "done", background_tasks: [], session_crons: [] },
    ];
    for (const event of events) {
      const input = { session_id: session, agent_type: agent, ...event };
      const [receipt, ...passive] = runHooks(own.root, input, env);
      assert.equal(receipt.status, 0, receipt.stderr);
      if (event.tool_name === "Bash") {
        assert.match(receipt.stderr, /^orchestrate-bash headless [0-9a-f]{64}\n$/);
        assert.equal(JSON.parse(receipt.stdout).hookSpecificOutput.permissionDecision, "deny");
      } else {
        assert.match(receipt.stderr, /^orchestrate-hook /);
        const record = JSON.parse(receipt.stderr.slice("orchestrate-hook ".length));
        assert.equal(record.event, event.hook_event_name);
        assert.equal(record.agent, agent);
        assert.equal(record.session, session);
      }
      for (const out of [...passive, ...runHooks(other.root, input, env)]) {
        assert.deepEqual([out.status, out.stdout, out.stderr], [0, "", ""]);
      }
    }
  });

  test(own.name + " completes a headless step with both sets of hooks and the other plugin's capture folder", () => {
    const sources = capture(scratch());
    const before = fs.readdirSync(sources.root);
    const w = fixture(own.chain, {}, { leaf: true, otherPlugin: other.root }, own);
    assert.equal(w.action.agent, agent);
    w.env[other.prefix + "_CLAUDE_CAPTURE"] = sources.root;
    const result = w.execute();
    assert.equal(result.completed, true, result.reason);
    assert.equal(result.result.status, "done");
    assert.deepEqual(fs.readdirSync(sources.root), before);
    assert.equal(fs.readFileSync(sources.native, "utf8"), "");

    // Positive control: the other plugin can write to this folder in its bound session.
    const { sessionId } = JSON.parse(fs.readFileSync(sources.binding, "utf8"));
    const [out] = runHooks(other.root, { hook_event_name: "PreToolUse", tool_name: "Agent",
      session_id: sessionId, tool_use_id: "bound", tool_input: { prompt: "task" } }, w.env);
    assert.equal(out.status, 0, out.stderr);
    assert.equal(JSON.parse(fs.readFileSync(sources.native, "utf8")).runId, "bound");
  });
}
