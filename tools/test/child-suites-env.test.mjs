// Suites of the shared folder and of both skills leave a foreign repository alone when Git variables point at it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { removeTree } from "../../shared/scripts/remove-tree.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");

// Observer construction is independent of the helper under test.
const observerEnv = () => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))),
  GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull, GIT_CONFIG_NOSYSTEM: "1",
  GIT_OPTIONAL_LOCKS: "0",
});
function observeGit(cwd, args) {
  const result = spawnSync("git", ["-c", "commit.gpgsign=false", ...args], {
    cwd, env: observerEnv(), encoding: "utf8", timeout: 30000,
  });
  assert.equal(result.error, undefined, String(result.error));
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function snapshot(victim) {
  const files = [];
  function walk(dir) {
    for (const name of fs.readdirSync(dir).sort()) {
      const file = path.join(dir, name);
      const stat = fs.lstatSync(file);
      const relative = path.relative(victim, file);
      if (stat.isDirectory()) {
        files.push([relative, "directory"]);
        walk(file);
      } else if (stat.isSymbolicLink()) {
        files.push([relative, "symlink", fs.readlinkSync(file)]);
      } else {
        files.push([relative, fs.readFileSync(file).toString("base64")]);
      }
    }
  }
  const state = {
    head: observeGit(victim, ["rev-parse", "HEAD"]),
    refs: observeGit(victim, ["show-ref"]),
    commits: observeGit(victim, ["rev-list", "--all", "--count"]),
    staged: observeGit(victim, ["ls-files", "--stage"]),
    index: fs.readFileSync(path.join(victim, ".git/index")),
  };
  walk(victim);
  return { ...state, files };
}

const required = [
  "the CLI exits 0 for good commits",
  "the start commit of an isolated OpenSpec run holds only openspec/changes/<id>/",
];
const representative = [
  "tools/test/commit-lint.test.mjs",
  "skills/openspec-orchestrate/test/openspec-isolation.test.mjs",
];
const combined = [
  ...representative,
  "shared/test/isolation.test.mjs",
  "shared/test/open-pr.test.mjs",
  "shared/test/pr-comment.test.mjs",
  ...["open-pr", "pr-comment", "provenance", "rule-levels", "agents"]
    .map((name) => `skills/10x-orchestrate/test/${name}.test.mjs`),
];

for (const scenario of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "combined"]) {
  test(`child tests preserve victim under ${scenario}`, { timeout: 600000 }, () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "as-env-victim-"));
    try {
      // A filesystem boundary survives the environment sanitizer.
      fs.writeFileSync(path.join(parent, ".git"), `gitdir: ${path.join(parent, "absent-git")}\n`);
      const plain = path.join(parent, "plain");
      const local = path.join(parent, "local");
      const victim = path.join(parent, "victim");
      for (const dir of [plain, local, victim]) fs.mkdirSync(dir);
      for (const args of [["rev-parse", "--show-toplevel"], ["rev-parse", "HEAD"]]) {
        const result = spawnSync("git", args, { cwd: plain, env: observerEnv(), timeout: 30000 });
        assert.equal(result.error, undefined);
        assert.equal(result.signal, null);
        assert.notEqual(result.status, 0, "plain scratch must not discover the enclosing worktree");
      }
      observeGit(local, ["init", "-q"]);
      assert.equal(fs.realpathSync(observeGit(local, ["rev-parse", "--show-toplevel"])), fs.realpathSync(local));
      observeGit(victim, ["init", "-q"]);
      fs.writeFileSync(path.join(victim, "sentinel"), "victim content\n");
      observeGit(victim, ["add", "sentinel"]);
      observeGit(victim, ["-c", "user.name=Observer", "-c", "user.email=observer@example.com",
        "commit", "-q", "-m", "test: victim"]);
      const before = snapshot(victim);
      const hostile = {
        GIT_DIR: path.join(victim, ".git"),
        GIT_WORK_TREE: victim,
        GIT_INDEX_FILE: path.join(victim, ".git/index"),
      };
      const files = scenario === "combined" ? combined : representative;
      const childEnv = {
        ...observerEnv(), TMPDIR: parent, TMP: parent, TEMP: parent, GH_LIVE: "0",
        ...(scenario === "combined" ? hostile : { [scenario]: hostile[scenario] }),
      };
      // Node marks test workers so a nested runner needs its own context.
      delete childEnv.NODE_TEST_CONTEXT;
      const result = spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...files], {
        cwd: ROOT, encoding: "utf8", timeout: 540000, maxBuffer: 32 * 1024 * 1024,
        env: childEnv,
      });
      const output = `${result.stdout}\n${result.stderr}`;
      assert.deepEqual(snapshot(victim), before, `victim changed under ${scenario}\n${output}`);
      assert.equal(result.error, undefined, `${result.error}\n${output}`);
      assert.equal(result.signal, null, output);
      assert.equal(result.status, 0, output);
      for (const name of required) {
        const line = result.stdout.split("\n").find((line) => line.startsWith("ok ") && line.includes(name));
        assert.ok(line && !line.includes("# SKIP"), `required Git test did not execute: ${name}\n${output}`);
      }
    } finally {
      removeTree(parent);
    }
  });
}
