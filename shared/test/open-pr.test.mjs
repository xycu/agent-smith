import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { runLockPath } from "../scripts/run-lock.mjs";
import { removeTree } from "../scripts/remove-tree.mjs";
import { chains, chainFixture } from "./chains.mjs";
import {
  skip, dirs, PR_URL, g, world, writePolicy, setAnswers, runScript, gitCalls, ghCalls, remoteRef, head,
  refuseWithoutWrites,
} from "./open-pr-cases.mjs";

after(() => {
  for (const d of dirs.splice(0)) removeTree(d);
});

for (const { id: chain } of chains) {
  for (const nest of [null, "apps/widget"]) {
    test(`${chain}: configured publication carries the branch through push and repeated PR creation (${nest})`, { skip }, () => {
      const w = world({ chain, prefix: "codex/", nest, identity: true });
      const args = ["demo", "--chain", chain];
      const result = runScript(w, args).json;
      assert.equal(result.pushed, true, JSON.stringify(result));
      assert.equal(result.branch, "codex/demo");
      assert.equal(result.base, "main");
      assert.equal(result.pr.action, "created");
      assert.equal(remoteRef(w), head(w));
      assert.deepEqual(gitCalls(w).find((a) => a[0] === "push"), ["push", "origin", "refs/heads/codex/demo:refs/heads/codex/demo"]);
      assert.equal(ghCalls(w).find((a) => a[1] === "create")[5], "codex/demo");
      setAnswers(w, { "pr-list": { out: JSON.stringify([{ number: 7, url: PR_URL, state: "OPEN" }]) } });
      assert.equal(runScript(w, args).json.pr.action, "existing");
      assert.equal(ghCalls(w).filter((a) => a[1] === "create").length, 1);
    });
  }

  test(`${chain}: saved suffix and archived report retain the original configured identity`, { skip }, () => {
    const defaults = world({ chain, identity: true });
    assert.equal(runScript(defaults, ["demo", "--chain", chain]).json.pushed, true);
    assert.equal(remoteRef(defaults), head(defaults));
    const w = world({ chain, prefix: "runs-", branch: "runs-demo-baseline", identity: true });
    const archive = path.join(w.root, chain === "10x" ? "context/archive/2026-11-16-demo" : "openspec/changes/archive/2026-11-16-demo");
    fs.mkdirSync(path.dirname(archive), { recursive: true });
    fs.renameSync(w.changeDir, archive);
    const report = path.join(archive, "agent-smith/report.md");
    const args = ["demo", "--chain", chain, "--report", report];
    assert.equal(runScript(w, args).json.pushed, true);
    assert.equal(remoteRef(w), head(w));
    w.changeDir = archive;
    writePolicy(w, { isolation: { require: true, branchPrefix: "changed/" } });
    const refused = refuseWithoutWrites(w, args);
    assert.match(refused.reason, /isolation.branchPrefix.*recorded branch runs-demo-baseline/);
    assert.match(refused.manual, /runs-demo-baseline/);
  });

  test(`${chain}: saved invalid-prefix drift names the retained branch and restoration prerequisite`, { skip }, () => {
    const w = world({ chain, prefix: "codex/", identity: true });
    fs.writeFileSync(path.join(w.root, "kept.txt"), "staged contents");
    g(w, w.wt, ["add", "--", path.relative(w.wt, path.join(w.root, "kept.txt"))]);
    fs.writeFileSync(path.join(w.root, "kept.txt"), "working contents");
    const refs = g(w, w.wt, ["show-ref"]);
    for (const prefix of [null, "", " ", "bad..ref/"]) {
      writePolicy(w, { isolation: { require: true, branchPrefix: prefix } });
      const refused = refuseWithoutWrites(w);
      for (const text of [refused.reason, refused.manual]) {
        assert.ok(text.includes(w.branch), text);
        assert.match(text, /isolation.branchPrefix/);
        assert.match(text, /restore|resume/i);
      }
      assert.equal(g(w, w.wt, ["show-ref"]), refs);
      assert.equal(remoteRef(w), null);
    }
  });

  test(`${chain}: malformed and contradictory recorded identities preserve working and staged contents`, { skip }, () => {
    const cases = ["{", "null", "[]", { id: "other", isolated: true, branch: "codex/demo", chain },
      { id: "demo", isolated: true, branch: "codex/demo", chain: chain === "10x" ? "openspec" : "10x" },
      { id: "demo" }, { id: "demo", isolated: false, branch: "codex/demo", chain },
      { id: "demo", isolated: true, branch: null, chain },
      { id: "demo", isolated: true, branch: "codex/demo-other", chain },
      { id: "demo", isolated: true, branch: "codex/@{-1}", chain }];
    const w = world({ chain, prefix: "codex/", identity: true });
    fs.writeFileSync(path.join(w.root, "kept.txt"), "staged contents");
    g(w, w.wt, ["add", "--", path.relative(w.wt, path.join(w.root, "kept.txt"))]);
    fs.writeFileSync(path.join(w.root, "kept.txt"), "working contents");
    for (const meta of cases) {
      fs.writeFileSync(path.join(w.changeDir, "agent-smith/meta.json"), typeof meta === "string" ? meta : JSON.stringify(meta));
      const result = refuseWithoutWrites(w);
      assert.match(result.reason, /saved run identity|Saved run identity|started on branch|Invalid run branch/);
    }
    assert.equal(remoteRef(w), null);
  });
}

for (const { id: chain } of chains) {
  test(`${chain}: publication holds the original run lock through push and PR creation after archive`, { skip }, () => {
    const w = world({ chain, identity: true });
    const archive = path.join(w.root, chainFixture(chain).archiveRoot, "2026-11-19-demo");
    fs.mkdirSync(path.dirname(archive), { recursive: true });
    fs.renameSync(w.changeDir, archive);
    const lock = path.join(w.fake, path.basename(runLockPath(path.join(w.changeDir, "agent-smith"))));
    const env = { TMPDIR: w.fake, EXPECTED_RUN_LOCK: lock };
    const args = [w.id, "--chain", chain, "--report", path.join(archive, "agent-smith/report.md")];
    const owner = JSON.stringify({ pid: process.pid, native: { threadId: "pending" } });
    fs.writeFileSync(lock, owner);
    const refused = runScript(w, args, { env }).json;
    assert.match(refused.reason, /^Execution suspended:/);
    assert.ok(refused.reason.includes(lock));
    assert.equal(refused.manual, null);
    assert.deepEqual(gitCalls(w), []);
    assert.deepEqual(ghCalls(w), []);
    assert.deepEqual(fs.readdirSync(w.fake).filter(f => f.endsWith(".lock")), [path.basename(lock)]);
    assert.equal(fs.readFileSync(lock, "utf8"), owner);

    fs.unlinkSync(lock); // Fixture owner releases its lock.
    const published = runScript(w, args, { env }).json;
    assert.equal(published.pr.action, "created", JSON.stringify(published));
    assert.equal(published.pushed, true);
    assert.deepEqual(fs.readdirSync(w.fake).filter(f => f.endsWith(".lock")), []);
  });
}
