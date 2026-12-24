import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { buildPlugins } from "../build-plugins.mjs";
import { cleanupAll, commitFiles, git, gitEnv, gitInit, scratch } from "../../shared/test/helpers.mjs";

const script = path.resolve(import.meta.dirname, "../publish-plugins.mjs");
const build = scratch().root;
const version = JSON.parse(fs.readFileSync(new URL("../../.claude-plugin/plugin.json", import.meta.url))).version;
const ref = "refs/heads/plugins";
before(() => buildPlugins(build));
after(cleanupAll);

function fixture(previous) {
  const project = scratch();
  const remote = scratch().root;
  const local = (...args) => git(project, args);
  const bare = (...args) => git(project, ["--git-dir=" + remote, ...args]);
  gitInit(project);
  local("init", "--bare", remote);
  local("remote", "add", "origin", remote);
  const file = ".claude-plugin/marketplace.json";
  commitFiles(project, [file, "old.txt"], { message: JSON.stringify({ metadata: { version: previous } }) });
  if (previous) local("push", "origin", "HEAD:" + ref);
  commitFiles(project, ["source"]);
  function publish(expected = 0, folder = build) {
    const result = spawnSync(process.execPath, [script, folder], {
      env: { ...gitEnv(project), GIT_ALLOW_PROTOCOL: "file" }, cwd: project.root, encoding: "utf8", timeout: 30000,
    });
    assert.equal(result.status, expected, result.error?.message ?? result.stderr);
    return result.stderr;
  }
  return { local, bare, publish, project, tip: () => bare("rev-parse", ref) };
}

test("first publication from main has exactly the build and no parent, a retry adds nothing", () => {
  const { local, bare, publish, tip } = fixture();
  const source = local("rev-parse", "HEAD");
  publish();
  const first = tip();
  assert.equal(bare("rev-list", "--parents", ref), first);
  assert.equal(bare("log", "-1", "--format=%B", ref), "chore(plugins): build v" + version + "\n\nSource commit " + source);
  const files = fs.readdirSync(build, { recursive: true }).filter(file => fs.statSync(path.join(build, file)).isFile());
  assert.deepEqual(bare("ls-tree", "-r", "--name-only", ref).split("\n").sort(), files.sort());
  assert.equal(bare("rev-parse", ref + ":README.md"), local("hash-object", path.join(build, "README.md")));
  publish();
  assert.equal(tip(), first);
  assert.equal(local("rev-parse", "HEAD"), source);
  assert.equal(local("status", "--porcelain"), "");
});

test("an update requires the exact release tag at HEAD and replaces the previous tree", () => {
  const { local, bare, publish, tip } = fixture("0.0.1");
  const first = tip();
  assert.match(publish(1), /tagged v/);
  assert.equal(tip(), first);
  local("tag", "-a", "v" + version, "-m", "release");
  publish();
  assert.equal(bare("rev-parse", ref + "^"), first);
  assert.equal(bare("ls-tree", ref, "old.txt"), "");
  assert.equal(JSON.parse(bare("show", ref + ":.claude-plugin/marketplace.json")).metadata.version, version);
});

test("refuse a changed build at the same version and a downgrade even with a tag", () => {
  for (const previous of [version, "99999.0.0"]) {
    const { local, publish, tip } = fixture(previous);
    const first = tip();
    local("tag", "v" + version);
    assert.match(publish(1), /newer than/);
    assert.equal(tip(), first);
  }
});

test("refuse a build with tests, an edited build and uncommitted source changes", () => {
  const { bare, publish, project } = fixture();
  const withTests = scratch().root;
  buildPlugins(withTests, { withTests: true });
  assert.match(publish(1, withTests), /unchanged build/);
  const edited = scratch().root;
  buildPlugins(edited);
  fs.appendFileSync(path.join(edited, "plugins/10x-orchestrate/shared/scripts/route.mjs"), "// edited\n");
  assert.match(publish(1, edited), /unchanged build/);
  fs.appendFileSync(path.join(project.root, "source"), "edited");
  assert.match(publish(1), /uncommitted changes/);
  assert.equal(bare("for-each-ref", ref), "");
});

test("a competing update during push becomes the parent on retry", () => {
  const { local, bare, publish, project } = fixture("0.0.1");
  local("tag", "v" + version);
  // Advance the bare branch once, after the client advertised its intended parent.
  fs.writeFileSync(path.join(project.root, ".git/hooks/pre-push"), `#!/bin/sh
set -eu
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
if test "$(git --git-dir="$2" rev-list --count refs/heads/plugins)" = 1; then
  parent=$(git --git-dir="$2" rev-parse refs/heads/plugins)
  next=$(git --git-dir="$2" commit-tree "$parent^{tree}" -p "$parent" -m concurrent)
  git --git-dir="$2" update-ref refs/heads/plugins "$next" "$parent"
fi
`, { mode: 0o755 });
  publish();
  assert.equal(bare("rev-list", "--count", ref), "3");
  assert.equal(bare("log", "-1", "--format=%s", ref + "^"), "concurrent");
});
