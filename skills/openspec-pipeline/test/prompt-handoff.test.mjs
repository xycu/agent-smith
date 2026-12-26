import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { cleanupAll, next, run, writeResult, readLogEntries, gitInit, git, gitEnv } from "../../../shared/test/helpers.mjs";
import { makeOpenspecProject, writeArtifacts } from "./openspec-helpers.mjs";
import { PRESET as preset, codexFixture, execute, calls } from "../../../shared/test/codex-helpers.mjs";

after(cleanupAll);
const ON = { prompts: { byFile: true } };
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

test("terminal completion and pre-archive commit clean task; archive remains inline", () => {
  for (const archive of [false, true]) {
    const p = makeOpenspecProject({ policy: ON, proposal: true, specs: 1, tasks: { done: 1 } });
    gitInit(p);
    git(p, ["add", "--", "context", "openspec"]);
    git(p, ["commit", "-qm", "test: project"]);
    const first = run(p, ["init", p.id, "--chain", "openspec", "--goal", "fix typo", ...(archive ? ["--archive"] : [])], { env: gitEnv(p) });
    assert.equal(first.json.step, "os-verify", first.stdout);
    canonical(p, first.json);
    writeArtifacts(p, { verify: "Verdict: PASS\nCritical: 0\nWarnings: 0\n" });
    writeResult(p, { status: "done" });
    const result = run(p, ["next", p.id, "--chain", "openspec"], { env: gitEnv(p) }).json;
    assert.equal(result.action, archive ? "archive" : "done", result.reason);
    assert.equal(fs.existsSync(taskPath(p)), false);
    assert.equal(result.promptFile, undefined);
    assert.equal(pending(p).pendingHandoff, undefined);
    if (archive) assert.doesNotMatch(git(p, ["ls-tree", "-r", "--name-only", "HEAD"]), /orchestrate\/prompt\.md/);
  }
});

test("ended OpenAI archive rejects file fields without a model launch", () => {
  const p = makeOpenspecProject({ policy: { ...preset, ...ON }, proposal: true, specs: 1, tasks: { done: 1 } });
  gitInit(p);
  git(p, ["add", "--", "context", "openspec"]);
  git(p, ["commit", "-qm", "test: project"]);
  const w = codexFixture("openspec", { project: p });
  // Resume with archive enabled, then supply the existing verification step's result.
  run(p, ["init", p.id, "--chain", "openspec", "--archive"], { env: w.env });
  writeArtifacts(p, { verify: "Verdict: PASS\nCritical: 0\nWarnings: 0\n" });
  writeResult(p, { status: "done" });
  const action = run(p, ["next", p.id, "--chain", "openspec"], { env: w.env }).json;
  assert.equal(action.action, "archive", action.reason);
  for (const fields of [{ promptFile: "forged.md" }, { pendingHandoff: {} }]) {
    const refused = execute(w, { ...action, ...fields }).json;
    assert.equal(refused.launched, false);
    assert.match(refused.reason, /Archive action/);
  }
  assert.equal(calls(w.fixture).length, 0);
});

test("actual emitted sizes fit normal roots on both providers", () => {
  const normalRoot = "/" + "r".repeat(99);
  for (const provider of ["claude", "openai"]) {
    const p = makeOpenspecProject({ policy: { ...(provider === "openai" ? preset : {}), ...ON } });
    const check = (result) => {
      const action = result.json;
      canonical(p, action);
      assert.equal(action.provider, provider);
      // Measure the maximum ordinary root independently of the checkout or TMPDIR length.
      const prompt = action.prompt.replace(JSON.stringify(taskPath(p)), JSON.stringify(path.join(normalRoot, action.promptFile)));
      const size = Buffer.byteLength(JSON.stringify({ ...action, root: normalRoot, prompt }, null, 2) + "\n");
      assert.ok(size <= 1536, `${provider}/${action.step}: ${size}`);
    };
    check(run(p, ["init", p.id, "--chain", "openspec", "--provider-mode", provider === "openai" ? "codex" : "claude", "--goal", "fix typo"]));
    writeResult(p, { status: "orchestrator-error", note: "dispatch unavailable" });
    check(next(p));
    writeArtifacts(p, { proposal: true, specs: 1, tasks: { open: 1 } });
    writeResult(p, { status: "done" });
    check(next(p));
  }
});
