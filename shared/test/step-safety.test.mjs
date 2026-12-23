import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pluginPolicy } from "../scripts/state.mjs";
import { promptText, ruleTail } from "../scripts/flow.mjs";
import { cleanupAll, pluginName, run, writeLog, writeMetaFile, entry, gitInit, gitEnv, commitFiles } from "./helpers.mjs";
import { chains, chainFixture } from "./chains.mjs";
import { safety } from "./step-safety-cases.mjs";

after(cleanupAll);
const policy = pluginPolicy();

for (const step of Object.keys(policy.steps)) {
  test(`${step} carries every shared safety invariant`, () => {
    safety(ruleTail(policy, { chain: step.startsWith("os-") ? "openspec" : "10x", step }));
  });
}

for (const { id: chain } of chains) for (const [step, templates] of chain === "10x" ? [
  ["plan", ["plan", "plan-revise", "plan-replan", "plan-rejected"]],
  ["plan-review", ["plan-review", "plan-review-confirm"]],
] : [["os-propose", ["os-propose"]]]) {
  for (const template of templates) {
    test(`${template} carries pre-publication planning acceptance`, () => {
      const text = promptText(policy, template) + "\n\n" + ruleTail(policy, {
        chain, step,
      });
      for (const phrase of ["before", "publication", "pushed branch", "open PR", "PR CI", "external PR comment", "Manual", "local fake Git/GitHub"]) {
        assert.ok(text.includes(phrase), `${template}: ${phrase}`);
      }
      if (step === "plan-review") {
        for (const phrase of ["phase Success Criteria", "canonical Progress", "move the row intact", "id, title and tick state", "plan brief", "distinct claim", "immutable", "signals.needsHuman"]) {
          assert.ok(text.includes(phrase), phrase);
        }
      }
    });
  }
}

for (const { id: chain } of chains) {
  for (const byFile of [false, true]) {
    test(`${chain} real dispatch retains safety and planning rules under overrides, byFile=${byFile}`, () => {
      const step = chainFixture(chain).firstStep;
      const options = { policy: { prompts: { byFile, suffix: "Replaced suffix.", [step]: "Replaced planning template." } } };
      const p = chainFixture(chain).makeProject(options);
      const action = (chainFixture(chain).init)(p, "fix typo").json;
      assert.equal(action.action, "run", action.reason);
      assert.equal(action.step, step);
      const text = byFile ? fs.readFileSync(path.join(p.root, action.promptFile), "utf8") : action.prompt;
      safety(text);
      assert.match(text, /Replaced planning template/);
      assert.match(text, /local fake Git\/GitHub/);
      assert.match(text, /PR CI/);
    });
  }
  test(`${chain} real archive action retains safety under overrides`, () => {
    const policy = { agents: { restricted: true, steps: { archive: "custom:archive", "os-archive": "custom:archive" } } };
    const p = chain === "10x" ? chainFixture("10x").makeProject({ policy, plan: chainFixture("10x").planText({ done: 1 }) })
      : chainFixture("openspec").makeProject({ policy, proposal: true, specs: 1, tasks: { done: 2, open: 0 }, verify: "Verdict: PASS\nCritical: 0\nWarnings: 0\n" });
    if (chain === "10x") {
      fs.writeFileSync(path.join(p.changeDir, "change.md"), "---\nchange_id: demo\nstatus: implemented\ncreated: 2026-10-30\n---\n");
      chainFixture("10x").writeReview(p, "plan-review", { verdict: "SOUND" });
      chainFixture("10x").writeReview(p, "impl-review", { verdict: "APPROVED" });
      writeLog(p, [entry(1, "plan"), entry(2, "plan-review"), entry(3, "implement"), entry(4, "impl-review")]);
    } else {
      writeLog(p, [entry(1, "os-apply", { template: "os-apply" }), entry(2, "os-verify", { review: { verdict: "PASS", critical: 0, warnings: 0 } })]);
    }
    writeMetaFile(p, { id: "demo", goal: "fix typo", chain, archive: true });
    gitInit(p);
    commitFiles(p, ["README.md"]);
    const action = run(p, ["next", p.id, "--chain", chain], { env: gitEnv(p) }).json;
    assert.equal(action.action, "archive", action.reason);
    assert.equal(action.agent, `${pluginName}:step`);
    safety(action.prompt);
  });
}
