// Environment boundaries of the shared helpers. tools/test/child-suites-env.test.mjs runs real child suites.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cleanEnv, gitEnv, git, run } from "./helpers.mjs";
import { removeTree } from "../scripts/remove-tree.mjs";

test("environment builders strip inherited Git keys and preserve explicit overrides", () => {
  const parent = { ...process.env };
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "as-env-unit-"));
  const project = { base, root: base };
  const inherited = {
    GIT_DIR: "/hostile/git", GIT_WORK_TREE: "/hostile/tree", GIT_INDEX_FILE: "/hostile/index",
    GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.bare", GIT_CONFIG_VALUE_0: "true",
    GIT_AUTHOR_NAME: "Hostile", GIT_COMMITTER_NAME: "Hostile",
    GIT_AUTHOR_DATE: "invalid", GIT_COMMITTER_DATE: "invalid",
    GIT_ARBITRARY_SENTINEL: "hostile", HAS_GIT_INSIDE: "keep",
  };
  try {
    Object.assign(process.env, inherited);
    const before = { ...process.env };
    const expected = Object.fromEntries(Object.entries(before).filter(([key]) => !key.startsWith("GIT_")));
    const first = cleanEnv();
    assert.deepEqual(first, expected);
    assert.notEqual(first, cleanEnv());
    process.env.HAS_GIT_INSIDE = "new";
    assert.equal(cleanEnv().HAS_GIT_INSIDE, "new");
    assert.equal(first.HAS_GIT_INSIDE, "keep");
    process.env.HAS_GIT_INSIDE = "keep";

    const fixture = gitEnv(project);
    assert.deepEqual(fixture, {
      ...expected, HOME: base,
      GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull, GIT_CONFIG_NOSYSTEM: "1",
      GIT_CEILING_DIRECTORIES: path.dirname(base),
      GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.com",
    });
    const script = path.join(base, "environment.mjs");
    fs.writeFileSync(script, "console.log(JSON.stringify(process.env));\n");
    assert.deepEqual(run(project, [], { script }).json, expected);
    const overrides = {
      ...fixture, HOME: base, PATH: `${base}${path.delimiter}${before.PATH}`,
      GIT_ARBITRARY_SENTINEL: "intentional", GIT_LOG: "fixture-log",
      GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "commit.gpgsign", GIT_CONFIG_VALUE_0: "false",
    };
    assert.deepEqual(run(project, [], { script, env: overrides }).json, { ...expected, ...overrides });
    git(project, ["init", "-q"]);
    const date = "2020-01-02T03:04:05+00:00";
    git(project, ["commit", "-q", "--allow-empty", "-m", "test: fixture"], { date });
    const seconds = Date.parse(date) / 1000;
    assert.equal(git(project, ["log", "-1", "--format=%an|%cn|%at|%ct"]), `Test|Test|${seconds}|${seconds}`);
    assert.deepEqual({ ...process.env }, before);
  } finally {
    for (const key of Object.keys(process.env)) if (!Object.hasOwn(parent, key)) delete process.env[key];
    Object.assign(process.env, parent);
    removeTree(base);
  }
});
