import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { cleanupAll, gitAvailable, chainRepo } from "../../../shared/test/helpers.mjs";
import * as fixture from "./fixture.mjs";

after(cleanupAll);
const { repo, worktree, initIn, head } = chainRepo(fixture);
const skip = !gitAvailable() && "git is not available";

test("2.1 init without change.md halts and makes no start commit (missing change.md)", { skip }, () => {
  const main = repo({ change: false });
  const wt = worktree(main);
  const before = head(wt);
  const res = initIn(wt);
  assert.equal(res.status, 1, res.stdout + res.stderr);
  assert.match(res.json.reason, /No change folder\. Run \/10x-new demo first\./);
  assert.equal(fs.existsSync(wt.agentDir), false);
  assert.equal(head(wt), before);
});
