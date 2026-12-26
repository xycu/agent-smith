// The project policy of version 1 stops every reader, and each chain reads only its own policy file.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { OLD_POLICY_FILE, OLD_POLICY_HALT } from "../scripts/chains.mjs";
import { projectPolicyFile, readIsolationPolicy } from "../scripts/run-identity.mjs";
import { loadPolicy, loadPrices } from "../scripts/state.mjs";
import { removeTree } from "../scripts/remove-tree.mjs";
import { cleanupAll, chainRunner, entry, git, gitAvailable, policyFile, scratch, seedRun } from "./helpers.mjs";
import { chains } from "./chains.mjs";
import { fixture as setupFixture, relChange, setup } from "./prepare-run-helpers.mjs";
import { hookPolicy, projectState, success } from "./prepare-run-cases.mjs";
import { dirs, refuseWithoutWrites, world } from "./open-pr-cases.mjs";

after(() => {
  for (const dir of dirs.splice(0)) removeTree(dir);
  cleanupAll();
});

const skip = !gitAvailable() && "git is not available";
const HALT = "Found context/foundation/agent-smith-policy.json, which this version does not read. Finish open agent-smith runs with the last 1.x release first. "
  + "Then move the keys to context/foundation/orchestrate-policy.json (10x) or openspec/orchestrate-policy.json (OpenSpec), remove the old file and commit the change. Nothing was written.";

function writeOld(root, text = "{}") {
  const file = path.join(root, OLD_POLICY_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

test("the policy readers refuse a missing chain instead of reading the 10x file", () => {
  const { root } = scratch();
  assert.equal(OLD_POLICY_HALT, HALT);
  for (const read of [() => projectPolicyFile(root), () => readIsolationPolicy(root), () => loadPrices(),
    () => loadPolicy(undefined, (message) => { throw new Error(message); })]) assert.throws(read, /needs a chain/);
});

for (const fixture of chains) {
  const { id: chain, makeProject, policyPath, liveRoot } = fixture;
  const run = chainRunner(fixture);
  const inBranch = (p, file) => path.relative(p.base, path.join(p.root, file));

  test(`${chain}: a leftover policy stops every command that needs a policy, also beside the new file`, () => {
    for (const both of [false, true]) {
      const project = makeProject();
      seedRun(project, [entry(1, fixture.firstStep, { result: undefined, ok: undefined })], chain === "10x" ? {} : { chain });
      if (!both) fs.unlinkSync(policyFile(project));
      // A file that does not parse is a leftover too.
      writeOld(project.root, "{ nope");
      const before = projectState(project);
      for (const args of [["init", "demo", "--goal", "x"], ["next", "demo"], ["status", "demo"], ["status", "demo", "--report"],
        ["risk", "demo"], ["usage", "demo", "1", "--tokens", "5"], ["compare", "demo", "--baseline", project.root]]) {
        const res = run(project, args);
        assert.equal(res.status, 1, res.stdout);
        assert.deepEqual(res.json, { action: "halt", reason: HALT }, args.join(" "));
      }
      assert.deepEqual(projectState(project), before);
      assert.equal(run(project, ["verify-archive", "demo"]).json.archived, false, "verify-archive reads no policy");
    }
  });

  for (const nest of [null, "apps/widget"]) {
    test(`${chain}: setup stops on a leftover policy in the checkout, in HEAD and in a branch without a worktree (${nest})`, { skip }, () => {
      const p = setupFixture(chain, nest);
      const stops = () => {
        const before = projectState(p);
        assert.equal(setup(p).reason, HALT);
        assert.deepEqual(projectState(p), before);
      };
      writeOld(p.root);
      stops();
      git(p, ["add", "--", inBranch(p, OLD_POLICY_FILE)]);
      git(p, ["commit", "-qm", "old policy"]);
      git(p, ["branch", "orchestrate/demo"]);
      // Only the branch tree and HEAD hold the file now.
      fs.unlinkSync(path.join(p.root, OLD_POLICY_FILE));
      stops();
      git(p, ["branch", "-D", "orchestrate/demo"]);
      stops();
      git(p, ["add", "--", inBranch(p, OLD_POLICY_FILE)]);
      git(p, ["commit", "-qm", "remove the old policy"]);
      success(p, "created");
    });
  }

  test(`${chain}: the readiness gate and the attached branch read the policy of the chain`, { skip }, () => {
    const p = setupFixture(chain, "apps/widget");
    fs.writeFileSync(policyFile(p), JSON.stringify(hookPolicy("exit 7")));
    git(p, ["add", "--", inBranch(p, policyPath)]);
    git(p, ["commit", "-qm", "failing readiness"]);
    assert.match(setup(p).reason, /Readiness command "exit 7"/);

    const q = setupFixture(chain, "apps/widget", true);
    const meta = path.join(q.root, relChange(chain), "orchestrate/meta.json");
    fs.mkdirSync(path.dirname(meta), { recursive: true });
    fs.writeFileSync(meta, JSON.stringify({ id: "demo", isolated: true, branch: "orchestrate/demo", ...(chain === "10x" ? {} : { chain }) }));
    fs.writeFileSync(policyFile(q), JSON.stringify({ isolation: { require: false } }));
    git(q, ["checkout", "-qb", "orchestrate/demo"]);
    git(q, ["add", "--", inBranch(q, liveRoot), inBranch(q, policyPath)]);
    git(q, ["commit", "-qm", "saved run without isolation"]);
    git(q, ["checkout", "-q", "-"]);
    assert.match(setup(q).reason, /Restore isolation\.require in the saved run before attachment/);
  });

  test(`${chain}: publication reports a leftover policy and writes nothing`, { skip }, () => {
    const w = world({ chain, identity: true });
    writeOld(w.root);
    assert.equal(refuseWithoutWrites(w).reason, `run is not isolated: ${HALT}`);
  });
}
