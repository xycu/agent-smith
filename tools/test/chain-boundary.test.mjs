import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { CHAINS, chainInfo, chainModule, loadChains } from "../../shared/scripts/chains.mjs";
import { pluginPolicy } from "../../shared/scripts/state.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const loader = "shared/scripts/chains.mjs";

// Keep quoted paths and URLs intact while ignoring explanatory comments.
function codeOnly(source) {
  return source.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\x60(?:\\.|[^\x60\\])*\x60|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    part => part.startsWith("/") ? " " : part);
}

const sources = fs.globSync(["shared/scripts/**/*.mjs", "skills/*/scripts/**/*.mjs"], { cwd: root });

test("scripts derive agent, command and session variable names from the plugin manifest", () => {
  for (const file of sources) {
    const source = fs.readFileSync(path.join(root, file), "utf8");
    assert.doesNotMatch(source, /orchestrate:(?:step|score)\b|ORCHESTRATE_CLAUDE_/, file);
  }
});

test("only the shared chain loader crosses the skill boundary", () => {
  assert.ok(sources.includes(loader));
  for (const file of sources) {
    const absolute = path.join(root, file);
    const code = codeOnly(fs.readFileSync(absolute, "utf8"));
    const shared = file.startsWith("shared/");
    if (shared && file !== loader) {
      for (const { skill } of CHAINS) {
        assert.ok(!code.includes(skill), file + " names " + skill);
      }
    }
    // Static imports, re-exports, side-effect imports and literal dynamic imports.
    for (const [, spec] of code.matchAll(/\b(?:from\s*|import\s*(?:\(\s*)?)["'\x60]([^"'\x60\n]+)["'\x60]/g)) {
      if (!spec.startsWith(".") && !spec.startsWith("/") && !spec.startsWith("file:")) continue;
      const target = fileURLToPath(new URL(spec, pathToFileURL(absolute)));
      const relative = path.relative(root, target).split(path.sep);
      if (relative[0] !== "skills") continue;
      assert.ok(!shared && file.startsWith("skills/" + relative[1] + "/"), file + " imports " + spec);
    }
    // Computed imports are confined to the loader.
    for (const [expression] of code.matchAll(/\bimport\s*\((?!\s*["'\x60])[^\n;]+/g)) {
      assert.ok(file === loader && expression.startsWith("import(pathToFileURL(file))"), file + " has an unverified " + expression);
    }
  }
});

test("guard: the router modules spawn no gh and make no git push (ADR-017)", () => {
  const router = ["route", "chains", "state", "steps", "flow", "isolation", "git-operation"].map(name => `shared/scripts/${name}.mjs`);
  for (const file of [...router, ...sources.filter(file => file.startsWith("skills/"))]) {
    const source = fs.readFileSync(path.join(root, file), "utf8");
    assert.equal(/["'`]gh["'`]/.test(source), false, `${file} must not call gh`);
    assert.equal(/["'`]push["'`]/.test(source), false, `${file} must not call git push`);
  }
});

test("guard: router scripts never call gh and policy.json has no prComment key", () => {
  // The standalone hook classifies literal gh commands. shared/test/step-guard.test.mjs pins its side-effect boundary.
  const excluded = ["pr-comment.mjs", "open-pr.mjs", "pr-common.mjs", "step-guard.mjs"];
  const scripts = sources.filter(file => !excluded.includes(path.basename(file)));
  for (const file of ["shared/scripts/flow.mjs", "skills/10x-orchestrate/scripts/chain.mjs"]) assert.ok(scripts.includes(file), file);
  for (const file of scripts) {
    const source = fs.readFileSync(path.join(root, file), "utf8");
    assert.equal(/["'`]gh["'`]/.test(source), false, `${file} must not call gh`);
  }
  assert.equal("prComment" in pluginPolicy(), false);
});

// A case that needs both skills belongs in tools/test/both-skills.test.mjs. The listed files only build a scratch rule
// tree or check the text of a shared document, so they pass without the other skill.
const namesOther = {
  "10x-orchestrate": ["rule-levels.test.mjs", "skill-loop.test.mjs"],
  "openspec-orchestrate": [],
};
test("the tests of one skill do not use the other skill", () => {
  for (const { id, skill } of CHAINS) {
    const sources = fs.globSync("skills/" + skill + "/test/**/*.mjs", { cwd: root });
    assert.ok(sources.length > 0, skill);
    for (const file of sources) {
      const code = codeOnly(fs.readFileSync(path.join(root, file), "utf8"));
      for (const other of CHAINS.filter((chain) => chain.id !== id)) {
        assert.ok(!code.includes("chainFixture(\"" + other.id + "\")"), file + " uses the fixture of " + other.id);
        assert.ok(namesOther[skill].includes(path.basename(file)) || !code.includes(other.skill), file + " names " + other.skill);
      }
    }
  }
});

test("the loader rejects unknown names and both chain modules expose the same interface", async () => {
  await assert.rejects(loadChains("unknown"), /Unknown chain unknown/);
  await loadChains();
  const members = CHAINS.map(({ id }) => {
    assert.equal(chainInfo(id).id, id);
    return Object.keys(chainModule(id)).sort();
  });
  assert.equal(members.length, 2);
  assert.deepEqual(members[0], members[1]);
});
