import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { cleanupAll, pluginCopy } from "./helpers.mjs";

after(cleanupAll);

test("Claude variables keep their original names and use shell-safe prefixes for renamed plugins", async () => {
  for (const [name, prefix] of [["agent-smith", "AGENT_SMITH"], ["10x-orchestrate", "_10X_ORCHESTRATE"], ["openspec-orchestrate", "OPENSPEC_ORCHESTRATE"]]) {
    const { root } = pluginCopy({ name, skills: [] });
    const { pluginIdentity } = await import(pathToFileURL(path.join(root, "shared/scripts/plugin-identity.mjs")));
    assert.deepEqual(pluginIdentity().claudeEnv, {
      session: prefix + "_CLAUDE_SESSION",
      agent: prefix + "_CLAUDE_AGENT",
      commit: prefix + "_CLAUDE_COMMIT",
      capture: prefix + "_CLAUDE_CAPTURE",
    });
  }
});

test("plugin identity reads its own manifest on demand and validates the whole name", async () => {
  const { root } = pluginCopy();
  const file = path.join(root, ".claude-plugin/plugin.json");
  fs.unlinkSync(file);
  const { pluginIdentity } = await import(pathToFileURL(path.join(root, "shared/scripts/plugin-identity.mjs")));
  assert.throws(pluginIdentity, /Cannot read .*plugin\.json/);
  for (const name of [undefined, null, 2, ["a"], "", "-a", "a-", "a--b", "A", "a_b", "a:b", "a\n"]) {
    fs.writeFileSync(file, JSON.stringify({ name }));
    assert.throws(pluginIdentity, /Invalid name .*plugin\.json/);
  }
  for (const name of ["a", "10x-orchestrate", "openspec-orchestrate"]) {
    fs.writeFileSync(file, JSON.stringify({ name }));
    const identity = pluginIdentity();
    assert.equal(identity.name, name);
    assert.equal(identity.stepAgent, `${name}:step`);
    assert.equal(identity.scoreAgent, `${name}:score`);
    assert.equal(identity.command("sample"), `/${name}:sample`);
  }
});

test("the guard and lifecycle hook exit 2 on a missing or invalid manifest, and the passive capture hook stays silent", () => {
  const { root } = pluginCopy();
  const file = path.join(root, ".claude-plugin/plugin.json");
  fs.unlinkSync(file);
  for (const contents of [null, "{", '{"name":"bad--plugin"}']) {
    if (contents !== null) fs.writeFileSync(file, contents);
    const start = script => spawnSync(process.execPath, [path.join(root, "shared/scripts", script)], {
      cwd: root, input: "{}", encoding: "utf8", timeout: 5000,
    });
    for (const script of ["step-guard.mjs", "claude-hook.mjs"]) {
      const result = start(script);
      assert.equal(result.status, 2, script + ": " + result.stderr);
      assert.match(result.stderr, /\.claude-plugin\/plugin\.json/);
      assert.equal(result.stdout, "");
    }
    const passive = start("claude-capture-hook.mjs");
    assert.deepEqual([passive.status, passive.stdout, passive.stderr], [0, "", ""]);
  }
});

test("the guard exits 2 even when its identity module cannot load", () => {
  const { root } = pluginCopy();
  const scripts = path.join(root, "shared/scripts");
  fs.unlinkSync(path.join(scripts, "plugin-identity.mjs"));
  const result = spawnSync(process.execPath, [path.join(scripts, "step-guard.mjs")], {
    cwd: root, input: "{}", encoding: "utf8", timeout: 5000,
  });
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /plugin-identity\.mjs/);
});
