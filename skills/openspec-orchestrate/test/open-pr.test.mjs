import test, { after } from "node:test";
import assert from "node:assert/strict";
import { removeTree } from "../../../shared/scripts/remove-tree.mjs";
import { skip, dirs, world, runScript, ghCalls, capturedBody } from "../../../shared/test/open-pr-cases.mjs";

after(() => {
  for (const d of dirs.splice(0)) removeTree(d);
});

// ---- chains and body ------------------------------------------------------------------

test("openspec chain: default report under openspec/changes and the id as title", { skip }, () => {
  const w = world({ chain: "openspec" });
  const res = runScript(w, ["demo", "--chain", "openspec"]);
  assert.equal(res.json.pr.action, "created", res.stdout);
  const create = ghCalls(w).find((a) => a[1] === "create");
  assert.equal(create[9], "chore(demo): demo");
  assert.ok(capturedBody(w).includes("Outcome: done"));
});
