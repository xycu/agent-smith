import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { cleanupAll, readMetaFile, run } from "../../../shared/test/helpers.mjs";
import { makeOpenspecProject } from "./openspec-helpers.mjs";

after(cleanupAll);

test("the leftover-word halt applies to the openspec chain too", () => {
  const project = makeOpenspecProject();
  const res = run(project, ["init", project.id, "--chain", "openspec", "--goal", "fix", "the", "bug"]);
  assert.equal(res.status, 1);
  assert.match(res.json.reason, /Unexpected argument\(s\) after the flags: the bug\./);
  assert.equal(fs.existsSync(project.agentDir), false);
});

test("the --key=value form works for the openspec chain", () => {
  const project = makeOpenspecProject();
  assert.equal(run(project, ["init", project.id, "--chain=openspec", "--goal=fix the bug"]).status, 0);
  assert.equal(readMetaFile(project).chain, "openspec");
});
