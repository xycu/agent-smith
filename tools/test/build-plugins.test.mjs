import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { buildPlugins, checkBuild } from "../build-plugins.mjs";
import { cleanupAll, cleanEnv, scratch } from "../../shared/test/helpers.mjs";

after(cleanupAll);
const source = path.resolve(import.meta.dirname, "../..");
const cli = (...args) => spawnSync(process.execPath, [path.join(source, "tools/build-plugins.mjs"), ...args], {
  env: cleanEnv(), encoding: "utf8", timeout: 30000,
});
const text = (root, file) => fs.readFileSync(path.join(root, file), "utf8");

test("CLI distinguishes usage from a nonempty destination and never overwrites it", () => {
  const { root } = scratch();
  assert.equal(cli().status, 2);
  assert.equal(cli(root, "--unknown").status, 2);
  fs.writeFileSync(path.join(root, "keep"), "original");
  assert.equal(cli(root).status, 1);
  assert.equal(text(root, "keep"), "original");
  assert.deepEqual(fs.readdirSync(root), ["keep"]);
});

test("two release builds have identical files, each with its own skill and guarded agent", () => {
  const { root } = scratch();
  const second = path.join(scratch().root, "new");
  buildPlugins(root);
  const result = cli(second);
  assert.equal(result.status, 0, result.stderr);
  const files = fs.readdirSync(root, { recursive: true }).sort();
  assert.deepEqual(fs.readdirSync(second, { recursive: true }).sort(), files);
  for (const file of files) {
    assert.ok(!file.split(path.sep).includes("test"), file);
    if (!fs.statSync(path.join(root, file)).isFile()) continue;
    assert.deepEqual(fs.readFileSync(path.join(root, file)), fs.readFileSync(path.join(second, file)), file);
  }
  const version = JSON.parse(text(source, ".claude-plugin/plugin.json")).version;
  const market = JSON.parse(text(root, ".claude-plugin/marketplace.json"));
  assert.equal(market.name, "10x-orchestrate");
  assert.equal(market.metadata.version, version);
  assert.deepEqual(market.plugins.map(entry => entry.name), ["10x-orchestrate", "openspec-orchestrate"]);
  for (const { name, source: dir, description, ...rest } of market.plugins) {
    assert.equal(dir, "./plugins/" + name);
    assert.ok(!("version" in rest));
    const dest = path.join(root, dir);
    assert.deepEqual(fs.readdirSync(path.join(dest, "skills")), [name]);
    assert.deepEqual(fs.readdirSync(path.join(dest, "agents")).sort(),
      name === "10x-orchestrate" ? ["score.md", "step.md"] : ["step.md"]);
    for (const host of ["claude", "codex"]) {
      const manifest = JSON.parse(text(dest, "." + host + "-plugin/plugin.json"));
      assert.equal(manifest.name, name);
      assert.equal(manifest.version, version);
      assert.equal(manifest.description, description);
      if (host === "codex") assert.deepEqual(manifest.hooks, {});
    }
    assert.ok(text(dest, "shared/rules/top.md").includes(name + ":step"));
    assert.equal(text(dest, "shared/scripts/route.mjs"), text(source, "shared/scripts/route.mjs"));
    const reference = text(dest, "docs/REFERENCE.md");
    assert.ok(reference.includes("`10x-orchestrate:score`"));
    assert.doesNotMatch(reference, /10x-10x-|openspec-10x-|10x-openspec-/);
    for (const folder of [dest, root]) {
      const readme = text(folder, "README.md");
      assert.ok(readme.includes("`/" + name + (name === "10x-orchestrate" ? " <change-id>" : " <change-name>")));
      assert.ok(readme.includes(name + "@" + market.name));
      assert.doesNotMatch(readme, /Preview/);
    }
  }
});

test("--with-tests copies the shared and own test files verbatim", () => {
  const { root } = scratch();
  const result = cli(root, "--with-tests");
  assert.equal(result.status, 0, result.stderr);
  for (const chain of ["10x", "openspec"]) {
    const dest = path.join(root, "plugins", chain + "-orchestrate");
    for (const dir of ["shared/test", "skills/" + chain + "-orchestrate/test"]) {
      const files = fs.readdirSync(path.join(dest, dir));
      assert.ok(files.some(file => file.endsWith(".test.mjs")));
      for (const file of files) {
        const name = path.join(dir, file);
        if (fs.statSync(path.join(dest, name)).isFile()) assert.equal(text(dest, name), text(source, name), name);
      }
    }
  }
});

for (const [label, damage, expected] of [
  ["a source agent name in a shipped script", root =>
    fs.appendFileSync(path.join(root, "shared/scripts/route.mjs"), "// orchestrate:step"), /Unreplaced plugin name/],
  ["missing hook script", root => fs.unlinkSync(path.join(root, "shared/scripts/step-guard.mjs")), /Invalid plugin path/],
  ["wrong version", root => {
    const file = ".codex-plugin/plugin.json";
    fs.writeFileSync(path.join(root, file), JSON.stringify({ ...JSON.parse(text(root, file)), version: "wrong" }));
  }, /version/],
  ["symlink", root => fs.symlinkSync("LICENSE", path.join(root, "link")), /regular file/],
  ["other skill", root => fs.mkdirSync(path.join(root, "skills/openspec-orchestrate")), /Unexpected skill/],
]) {
  test("build validation rejects " + label, () => {
    const { root } = scratch();
    buildPlugins(root);
    damage(path.join(root, "plugins/10x-orchestrate"));
    assert.throws(() => checkBuild(root), expected);
  });
}

test("build validation accepts agent names that are already final", () => {
  const { root } = scratch();
  buildPlugins(root);
  fs.appendFileSync(path.join(root, "plugins/openspec-orchestrate/docs/REFERENCE.md"),
    "\n`10x-orchestrate:step`, `openspec-orchestrate:step`, `10x-orchestrate:score`\n");
  checkBuild(root);
});
