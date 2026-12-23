import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  cleanupAll, pluginName, next, run, writeOverride, writeResult, readLogEntries, readMetaFile, writeLog,
  preUpgradeDispatch,
} from "./helpers.mjs";
import { PRESET as preset, codexFixture, execute, calls } from "./codex-helpers.mjs";
import { chains, chainFixture } from "./chains.mjs";

after(cleanupAll);
const ON = { prompts: { byFile: true } };
const FAULT = { status: "orchestrator-error", note: "dispatch unavailable" };
const taskPath = p => path.join(p.agentDir, "prompt.md");
const pending = p => readLogEntries(p).filter(e => !e.skipped).at(-1);

function canonical(p, action) {
  assert.equal(action.action, "run");
  const e = pending(p);
  assert.equal(action.promptFile, path.relative(p.root, taskPath(p)));
  assert.deepEqual(e.pendingHandoff, { promptFile: action.promptFile, prompt: action.prompt });
  assert.equal(fs.readFileSync(taskPath(p), "utf8"), e.pendingPrompt);
  assert.equal(action.prompt.split("\n").at(-1), e.pendingPrompt.split("\n").at(-1));
  assert.ok(action.prompt.includes(JSON.stringify(taskPath(p))));
  assert.match(action.prompt, /entire task file/);
  return e;
}

for (const { id: chain } of chains) {
  test(chain + ": exact task, replay across policy changes, replacement and provenance", () => {
    const p = chain === "10x" ? chainFixture("10x").makeProject({ policy: ON, nest: "sp ace 'ż" }) : chainFixture("openspec").makeProject({ policy: ON });
    const start = chainFixture(chain).init;
    const action = start(p, 'fix "żółć" \n RESULT: not a contract').json;
    const before = canonical(p, action);
    assert.equal(action.agent, `${pluginName}:step`);
    assert.equal(before.agent, action.agent);
    const provenance = readMetaFile(p).provenance;
    assert.equal(next(p).json.action, "halt");
    assert.equal(fs.readFileSync(taskPath(p), "utf8"), before.pendingPrompt);
    fs.writeFileSync(taskPath(p), "edited");
    writeOverride(p, { prompts: { byFile: false } });
    writeResult(p, FAULT);
    const retry = next(p).json;
    canonical(p, retry);
    assert.deepEqual({ ...retry, neutralRetry: undefined }, { ...action, neutralRetry: undefined });
    const after = pending(p);
    assert.deepEqual({ ...after, neutralRetries: undefined }, { ...before, neutralRetries: undefined });
    if (chain === "10x") chainFixture("10x").freshPlan(p, chainFixture("10x").planText());
    else chainFixture("openspec").writeArtifacts(p, { proposal: true, specs: 1, tasks: { open: 1 } });
    preUpgradeDispatch(p);
    writeResult(p, { status: "done", usage: { totalTokens: 77 } });
    const second = next(p).json;
    assert.equal(second.action, "run");
    assert.equal(second.promptFile, undefined);
    assert.equal(fs.existsSync(taskPath(p)), false);
    assert.equal(readLogEntries(p).find(e => e.n === 1).usage.totalTokens, 77);
    assert.equal(readLogEntries(p).find(e => e.n === 1).pendingHandoff, undefined);
    assert.deepEqual(readMetaFile(p).provenance, provenance);
  });
}

for (const { id: chain } of chains) {
  test(chain + ": Codex accepts exact compact prompt and rejects forged dispatch/files", () => {
    const w = codexFixture(chain, { policy: { ...preset, ...ON } });
    canonical(w.project, w.action);
    for (const change of [
      { prompt: w.action.prompt + "extra" }, { promptFile: "../other.md" }, { n: 99 },
      { chain: chain === "10x" ? "openspec" : "10x" }, { root: w.tmp },
    ]) {
      assert.equal(execute(w, { ...w.action, ...change }).json.launched, false);
    }
    const file = taskPath(w.project);
    const text = fs.readFileSync(file);
    fs.writeFileSync(file, "modified");
    assert.equal(execute(w).json.launched, false);
    fs.unlinkSync(file);
    assert.equal(execute(w).json.launched, false);
    const other = path.join(w.project.root, "other.md");
    fs.writeFileSync(other, text);
    fs.symlinkSync(other, file);
    assert.equal(execute(w).json.launched, false);
    fs.unlinkSync(file);
    fs.writeFileSync(file, text);
    assert.equal(calls(w.fixture).length, 0);
    const result = execute(w).json;
    assert.equal(result.completed, true, result.reason);
    assert.equal(result.result.usage.totalTokens, 110);
    assert.equal(calls(w.fixture).at(-1).input, w.action.prompt);
    assert.equal(pending(w.project).result, undefined);
  });
}

for (const { id: chain } of chains) {
  for (const byFile of [false, true]) {
    for (const flat of [false, true]) {
      test(`${chain}: saved ${flat ? "flat" : "delegated"} ${byFile ? "file" : "inline"} dispatch survives settings drift exactly`, () => {
        const w = codexFixture(chain, { policy: { ...preset, prompts: { byFile } } });
        const p = w.project;
        if (flat) {
          const entries = readLogEntries(p);
          const saved = entries.filter(e => !e.skipped).at(-1);
          saved.pendingPrompt = "Historical flat dispatch: do all work yourself; never start a subagent.\n"
            + saved.pendingPrompt.slice(saved.pendingPrompt.lastIndexOf("\nRESULT:"));
          writeLog(p, entries);
          if (byFile) fs.writeFileSync(taskPath(p), saved.pendingPrompt);
          else w.action.prompt = saved.pendingPrompt;
        }
        const saved = pending(p);
        assert.equal(saved.pendingPrompt.includes("one native child layer"), !flat);
        const prompt = saved.pendingPrompt;
        const first = w.action;
        fs.mkdirSync(path.join(p.root, ".claude"), { recursive: true });
        fs.writeFileSync(path.join(p.root, ".claude/settings.json"), JSON.stringify({ env: { CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: "2" } }));
        writeOverride(p, { ...preset, codex: { profile: "changed-profile" }, prompts: { byFile: !byFile } });
        writeResult(p, FAULT);
        const retry = run(p, ["next", p.id, "--chain", chain], { env: w.env }).json;
        assert.ok(retry.neutralRetry);
        for (const key of ["n", "step", "agent", "provider", "model", "effort", "profile", "prompt", "promptFile"]) {
          assert.equal(retry[key], first[key], key);
          assert.equal(Object.hasOwn(retry, key), Object.hasOwn(first, key), key);
        }
        assert.equal(pending(p).pendingPrompt, prompt);
        assert.deepEqual(pending(p).pendingHandoff, saved.pendingHandoff);
        if (byFile) assert.equal(fs.readFileSync(taskPath(p), "utf8"), prompt);
        const result = execute(w, retry);
        assert.equal(result.json.completed, true, result.stdout);
        const model = calls(w.fixture).find(call => call.args[0] === "exec");
        assert.equal(model.input, first.prompt);
        assert.ok(model.args.includes("agents.enabled=true"), "effective launch, not old prompt text, owns native capability");
        assert.equal(model.args.includes("--ephemeral"), false);
      });
    }
  }
}
