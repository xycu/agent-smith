import test, { after } from "node:test";
import assert from "node:assert/strict";
import { cleanupAll, init, writeLog, readLogEntries, writeResult, run } from "./helpers.mjs";
import { chains, chainFixture } from "./chains.mjs";

after(cleanupAll);
const FAULT = { status: "orchestrator-error", note: "prompt truncated\nby the harness" };

for (const { id: chain } of chains) {
  for (const agent of [undefined, "custom:historical"]) {
    test(chain + ": neutral replay preserves the exact historical agent field " + String(agent), () => {
      const project = chainFixture(chain).makeProject();
      assert.equal(init(project, "fix typo", ["--chain", chain]).json.action, "run");
      const [logged] = readLogEntries(project).filter((e) => !e.skipped);
      if (agent === undefined) delete logged.agent;
      else logged.agent = agent;
      logged.pendingPrompt = "Historical task before safety upgrade.\nRESULT: historical";
      writeLog(project, [logged]);
      const prompt = logged.pendingPrompt;
      writeResult(project, FAULT);
      const replay = run(project, ["next", project.id, "--chain", chain]).json;
      assert.equal(replay.action, "run");
      assert.equal(replay.prompt, prompt);
      assert.equal(Object.hasOwn(replay, "agent"), agent !== undefined);
      assert.equal(replay.agent, agent);
      assert.equal(readLogEntries(project)[0].agent, agent);
    });
  }
}
