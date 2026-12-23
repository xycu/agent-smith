import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  cleanupAll, pluginName, writeLog, writeMetaFile, entry, run, gitAvailable, gitEnv, gitInit, commitFiles,
} from "../../../shared/test/helpers.mjs";
import { makeOpenspecProject, initOpenspec } from "./openspec-helpers.mjs";
import { pluginPolicy } from "../../../shared/scripts/state.mjs";
import { loadChains } from "../../../shared/scripts/chains.mjs";
import { promptProblem } from "../../../shared/scripts/flow.mjs";
import { removeTree } from "../../../shared/scripts/remove-tree.mjs";

await loadChains();

const OS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const POLICY = pluginPolicy();
const SUFFIX = POLICY.prompts.suffix;
const TOP = fs.readFileSync(path.resolve(import.meta.dirname, "../../../shared/rules/top.md"), "utf8").trim();
const TOP_LINES = TOP.split("\n");
const RESULT_LINE = TOP_LINES.at(-1);
const OS_CHAIN = fs.readFileSync(path.join(OS_DIR, "rules/chain.md"), "utf8").trim();
const noGit = !gitAvailable() && "git is not available";

const scratch = [];
after(() => {
  cleanupAll();
  for (const dir of scratch.splice(0)) removeTree(dir);
});

// Asserts that each part occurs in `text` once and in the given order.
function inOrder(text, parts, label) {
  let at = -1;
  for (const part of parts) {
    const next = text.indexOf(part);
    assert.ok(next >= 0, `${label}: missing ${part.slice(0, 60)}`);
    assert.equal(text.indexOf(part, next + 1), -1, `${label}: ${part.slice(0, 60)} occurs twice`);
    assert.ok(next > at, `${label}: ${part.slice(0, 60)} is out of order`);
    at = next;
  }
}

test("(a) an OpenSpec run prompt: template, chain defaults, suffix, chain file, top.md, RESULT line last", () => {
  const project = makeOpenspecProject({ policy: { prompts: { "chain-openspec": "Chain default of OpenSpec for {id}." } } });
  const res = initOpenspec(project, "Add a greeting script");
  assert.equal(res.json.step, "os-propose", res.stdout);
  const prompt = res.json.prompt;
  inOrder(prompt, ["Run /openspec-propose", "Chain default of OpenSpec for demo.", SUFFIX, OS_CHAIN.replaceAll("{id}", "demo"), TOP], "os-propose");
  assert.equal(prompt.includes("Chain default of 10x"), false);
  assert.equal(prompt.split("\n").at(-1), RESULT_LINE);
});

test("(e) the os-archive prompt of the OpenSpec chain ends with the chain file and top.md", { skip: noGit }, () => {
  const project = makeOpenspecProject({ proposal: true, specs: 1, tasks: { done: 2, open: 0 }, verify: "Verdict: PASS\nCritical: 0\nWarnings: 0\n" });
  writeLog(project, [entry(1, "os-apply", { template: "os-apply" }), entry(2, "os-verify", { review: { verdict: "PASS", critical: 0, warnings: 0 } })]);
  writeMetaFile(project, { id: "demo", goal: "Add a thing", chain: "openspec", archive: true });
  gitInit(project);
  commitFiles(project, ["README.md"]);
  const res = run(project, ["next", project.id], { env: gitEnv(project) });
  assert.equal(res.json.action, "archive", res.stdout);
  assert.equal(res.json.agent, `${pluginName}:step`);
  assert.ok(res.json.prompt.endsWith("\n\n" + SUFFIX + "\n\n" + OS_CHAIN.replaceAll("{id}", "demo") + "\n\n" + TOP), res.json.prompt.slice(-600));
});

test("(f) the chain defaults and the os-archive template take only {id}", () => {
  const res = initOpenspec(makeOpenspecProject({ policy: { prompts: { "chain-openspec": "Goal {goal}" } } }), "Add a thing");
  assert.equal(res.json.action, "halt", res.stdout);
  assert.match(res.json.reason, /policy\.prompts\.chain-openspec uses \{goal\}, which the router never fills\. Known placeholders: id\./);
  const over = (text) => promptProblem({ ...POLICY, prompts: { ...POLICY.prompts, "os-archive": text } });
  assert.equal(over("Archive {id}."), null);
  assert.match(over("Archive {id} for {goal}."), /^policy\.prompts\.os-archive uses \{goal\}, which the router never fills\. Known placeholders: id\. /);
});

test("(h) the chain file opens with its always-true heading", () => {
  assert.match(OS_CHAIN.split("\n")[0], /^Always-true rules of the OpenSpec chain:$/);
});
