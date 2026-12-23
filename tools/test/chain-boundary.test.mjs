import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { CHAINS, chainInfo, chainModule, loadChains } from "../../shared/scripts/chains.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const loader = "shared/scripts/chains.mjs";

// Keep quoted paths and URLs intact while ignoring explanatory comments.
function codeOnly(source) {
  return source.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\x60(?:\\.|[^\x60\\])*\x60|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    part => part.startsWith("/") ? " " : part);
}

test("only the shared chain loader crosses the skill boundary", () => {
  const sources = fs.globSync(["shared/scripts/**/*.mjs", "skills/*/scripts/**/*.mjs"], { cwd: root });
  assert.ok(sources.includes(loader));
  for (const file of sources) {
    const absolute = path.join(root, file);
    const code = codeOnly(fs.readFileSync(absolute, "utf8"));
    const shared = file.startsWith("shared/");
    if (shared && file !== loader) {
      for (const { skill } of CHAINS) {
        assert.ok(!code.replaceAll("/agent-smith:" + skill, "").includes(skill), file + " names " + skill);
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
    // Computed imports are confined to the loader and the three legacy
    // forwarders, whose literal URLs point back into shared/scripts/.
    for (const [expression] of code.matchAll(/\bimport\s*\((?!\s*["'\x60])[^\n;]+/g)) {
      if (file === loader && expression.startsWith("import(pathToFileURL(file))")) continue;
      assert.ok(!shared && expression === "import(pathToFileURL(process.argv[1]))"
        && code.includes('new URL("../../../shared/scripts/'), file + " has an unverified " + expression);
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
