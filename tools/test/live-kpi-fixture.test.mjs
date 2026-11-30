import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { removeTree } from "../../skills/10x-pipeline/scripts/remove-tree.mjs";
import { copyFixture, fixtureId, fixtureRunRoot, seedFixture } from "../live-kpi-fixture.mjs";

const scripts = path.resolve(import.meta.dirname, "../../skills/10x-pipeline/scripts");
const acceptance = path.resolve(import.meta.dirname, "../../fixtures/live-kpi/acceptance.mjs");

function scratch(t) {
  const temp = process.env.GITHUB_ACTIONS === "true" ? process.env.RUNNER_TEMP : os.tmpdir();
  const directory = fs.realpathSync(fs.mkdtempSync(path.join(temp, "live-kpi-fixture-")));
  t.after(() => removeTree(directory));
  return directory;
}

function commands(directory) {
  const env = {
    PATH: process.env.PATH, HOME: directory, TMPDIR: directory, GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: os.devNull, GIT_ALLOW_PROTOCOL: "file", GIT_TERMINAL_PROMPT: "0",
    GIT_CEILING_DIRECTORIES: directory,
  };
  const run = (cmd, cwd, args, extra = {}) => execFileSync(cmd, args, {
    cwd, env: { ...env, ...extra }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30000,
  }).trim();
  const git = (cwd, ...args) => run("git", cwd, args);
  const node = (cwd, args, extra) => run(process.execPath, cwd, args, extra);
  return { env, git, node };
}

function prepare(t, chain) {
  const directory = scratch(t);
  const source = copyFixture(chain, directory);
  seedFixture(directory);
  const { git, node } = commands(directory);
  const setup = JSON.parse(node(source, [path.join(scripts, "prepare-run.mjs"), fixtureId, "--chain", chain]));
  assert.equal(setup.reason, null);
  assert.equal(setup.case, "created");
  assert.deepEqual(setup.base, { remote: "origin", branch: "main", behind: 0 });
  assert.equal(setup.runRoot, fixtureRunRoot(directory));
  return { directory, source, runRoot: setup.runRoot, git, node };
}

for (const chain of ["10x", "openspec"]) {
  test(`${chain} baseline passes and seeded acceptance fails`, async t => {
    const directory = scratch(t);
    const source = copyFixture(chain, directory);
    if (chain === "openspec") {
      const skills = path.join(source, ".agents/skills/generated");
      fs.mkdirSync(skills, { recursive: true });
      fs.writeFileSync(path.join(skills, "SKILL.md"), "# Generated between stages\n");
    }
    assert.equal(seedFixture(directory), source);
    const { git, node, env } = commands(directory);
    assert.deepEqual(fs.readdirSync(source).filter(name => ["openspec", "context"].includes(name)),
      [chain === "openspec" ? "openspec" : "context"]);
    const tracked = git(source, "ls-files").split("\n");
    const changes = chain === "openspec" ? [
      "openspec/config.yaml", "openspec/specs/slugification/spec.md", ".agents/skills/generated/SKILL.md",
      ...["proposal.md", "specs/slugification/spec.md", "tasks.md"].map(file => `openspec/changes/${fixtureId}/${file}`),
    ] : [`context/changes/${fixtureId}/change.md`];
    for (const file of changes) assert.ok(tracked.includes(file), file);
    assert.ok(!tracked.some(file => file.endsWith("acceptance.mjs") || file.endsWith("/plan.md")));
    assert.equal(git(source, "symbolic-ref", "--short", "refs/remotes/origin/HEAD"), "origin/main");
    assert.equal(git(source, "rev-parse", "origin/main"), git(source, "rev-parse", "HEAD"));
    node(source, ["--test"]);
    const { slugify } = await import(pathToFileURL(path.join(source, "slugify.mjs")).href);
    assert.equal(slugify("a---b"), "a---b");
    const check = spawnSync(process.execPath, [acceptance, source], { cwd: directory, env, encoding: "utf8", timeout: 10000 });
    assert.equal(check.status, 1);
    assert.match(check.stderr, /AssertionError/);
  });

  test(`${chain} prepare-run creates the registered linked worktree`, t => {
    const { directory, source, runRoot, git } = prepare(t, chain);
    assert.notEqual(runRoot, source);
    assert.equal(git(runRoot, "symbolic-ref", "--short", "HEAD"), `agent-smith/${fixtureId}`);
    assert.equal(git(source, "symbolic-ref", "--short", "HEAD"), "main");
    assert.equal(git(runRoot, "rev-parse", "HEAD"), git(source, "rev-parse", "HEAD"));
    fs.renameSync(runRoot, runRoot + "-moved");
    fs.symlinkSync(source, runRoot, "dir");
    assert.throws(() => fixtureRunRoot(directory), /Unsafe fixture worktree path/);
  });

  test(`${chain} terminal publication updates only the local run branch and skips gh`, t => {
    const { directory, source, runRoot, git, node } = prepare(t, chain);
    const origin = path.join(directory, "origin.git");
    assert.equal(git(runRoot, "remote"), "origin");
    assert.equal(git(runRoot, "remote", "get-url", "--push", "--all", "origin"), origin);
    assert.equal(git(origin, "rev-parse", "--is-bare-repository"), "true");
    const main = git(origin, "rev-parse", "refs/heads/main");
    git(runRoot, "commit", "--allow-empty", "-m", "test: verify the fixture publication path");
    const bin = path.join(directory, "bin");
    const sentinel = path.join(directory, "gh-called");
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, "gh"), '#!/bin/sh\n: > "$GH_SENTINEL"\nexit 99\n', { mode: 0o755 });
    const published = JSON.parse(node(runRoot, [path.join(scripts, "open-pr.mjs"), fixtureId, "--chain", chain], {
      PATH: bin + path.delimiter + process.env.PATH, GH_SENTINEL: sentinel,
    }));
    assert.equal(published.pushed, true);
    assert.equal(published.pr.action, "skipped");
    assert.match(published.pr.reason, /not a github\.com repository/);
    assert.equal(fs.existsSync(sentinel), false);
    const branch = `refs/heads/agent-smith/${fixtureId}`;
    assert.deepEqual(git(origin, "for-each-ref", "--format=%(refname)").split("\n"), [branch, "refs/heads/main"]);
    assert.equal(git(origin, "rev-parse", branch), git(runRoot, "rev-parse", "HEAD"));
    assert.equal(git(origin, "rev-parse", "refs/heads/main"), main);
    assert.equal(git(source, "rev-parse", "HEAD"), main);
  });
}

test("fixture setup rejects an unknown overlay and an occupied directory", t => {
  const directory = scratch(t);
  assert.throws(() => copyFixture("../base", directory), /Expected chain/);
  assert.deepEqual(fs.readdirSync(directory), []);
  copyFixture("10x", directory);
  assert.throws(() => copyFixture("openspec", directory), /empty scratch/);
  seedFixture(directory);
  assert.throws(() => seedFixture(directory), /fresh source and origin/);
});
