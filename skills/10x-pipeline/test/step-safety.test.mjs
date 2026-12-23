import test, { after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { cleanupAll, run, gitInit, git, gitEnv } from "../../../shared/test/helpers.mjs";
import { makeProject } from "./fixture.mjs";
import { safety } from "../../../shared/test/step-safety-cases.mjs";

after(cleanupAll);

test("real isolated run carries safety before its final RESULT", () => {
  const main = makeProject({ policy: { isolation: { require: true } } });
  gitInit(main);
  git(main, ["add", "--", "context"]);
  git(main, ["commit", "-qm", "test: project"]);
  const root = path.join(main.base, ".claude/worktrees/agent-smith-demo");
  git(main, ["worktree", "add", "-qb", "agent-smith/demo", root]);
  const p = { ...main, root };
  const action = run(p, ["init", p.id, "--goal", "fix typo"], { env: gitEnv(p) }).json;
  assert.equal(action.action, "run", action.reason);
  safety(action.prompt);
  assert.ok(action.prompt.includes(root));
});
