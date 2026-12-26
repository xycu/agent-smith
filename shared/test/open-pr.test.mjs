import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { runLockPath } from "../scripts/run-lock.mjs";
import { removeTree } from "../scripts/remove-tree.mjs";
import { chains, chainFixture } from "./chains.mjs";
import {
  skip, dirs, PR_URL, g, commitFile, world, writePolicy, setAnswers, runScript, gitCalls, ghCalls, remoteRef, head,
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
    const report = path.join(archive, "orchestrate/report.md");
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
      fs.writeFileSync(path.join(w.changeDir, "orchestrate/meta.json"), typeof meta === "string" ? meta : JSON.stringify(meta));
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
    const lock = path.join(w.fake, path.basename(runLockPath(path.join(w.changeDir, "orchestrate"))));
    const env = { TMPDIR: w.fake, EXPECTED_RUN_LOCK: lock };
    const args = [w.id, "--chain", chain, "--report", path.join(archive, "orchestrate/report.md")];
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

// ---- secret file names (ADR-017, Amendment 4); every value is fake ------------------------

const FAKE_SECRET = "API_KEY=fake-value\n";
const leave = (w, file) => {
  fs.mkdirSync(path.dirname(path.join(w.wt, file)), { recursive: true });
  fs.writeFileSync(path.join(w.wt, file), FAKE_SECRET);
};
const commitSecret = (w, file) => commitFile(w, w.wt, file, FAKE_SECRET, "chore(demo): step 1 implement");

function assertSecretStop(w, files, args = [w.id, "--chain", w.chain]) {
  const res = runScript(w, args);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.json.pushed, false, res.stdout);
  assert.equal(res.json.reason, `possible secret files: ${files.join(", ")}`);
  assert.doesNotMatch(res.json.manual, /git\b.*\bpush|gh pr create/);
  assert.match(res.json.manual, /run the script again/);
  assert.equal(res.json.pr.action, "skipped");
  assert.equal(remoteRef(w), null);
  assert.ok(gitCalls(w).every((a) => a[0] !== "push"));
  assert.deepEqual(ghCalls(w), []);
  return res.json;
}

for (const { id: chain } of chains) {
  test(`${chain}: an unignored secret file is neither committed nor pushed, and the output names it`, { skip }, () => {
    const w = world({ chain });
    leave(w, ".env.local");
    leave(w, "certs/Server.KEY");
    const before = head(w);
    const json = assertSecretStop(w, [".env.local", "certs/Server.KEY"]);
    assert.equal(json.committed, false);
    assert.equal(json.commitError, json.reason);
    assert.equal(head(w), before);
    assert.equal(g(w, w.wt, ["diff", "--cached", "--name-only"]), "", "nothing is staged");
  });

  test(`${chain}: a secret file of an earlier step commit stops the push, also when a later commit deletes it`, { skip }, () => {
    const w = world({ chain });
    commitSecret(w, ".env.local");
    assertSecretStop(w, [".env.local"]);
    g(w, w.wt, ["rm", "-q", ".env.local"]);
    g(w, w.wt, ["commit", "-q", "-m", "chore(demo): step 2 implement"]);
    assertSecretStop(w, [".env.local"]);
  });
}

// The rest does not depend on the chain. A built plugin holds only one, so take the first.
const anyChain = chains[0].id;
const anyArgs = ["demo", "--chain", anyChain];

test("secret files: a leftover and a committed one are named together, and a staged one counts as a leftover", { skip }, () => {
  const w = world({ chain: anyChain });
  commitSecret(w, "id_rsa");
  leave(w, "deploy.pem");
  g(w, w.wt, ["add", "deploy.pem"]);
  assertSecretStop(w, ["deploy.pem", "id_rsa"]);
});

test("secret files: a rename to a secret name and a file added by a merge commit stop the push", { skip }, () => {
  const w = world({ chain: anyChain });
  commitFile(w, w.wt, "settings.txt", FAKE_SECRET, "chore(demo): step 1 implement");
  g(w, w.wt, ["mv", "settings.txt", ".env"]);
  g(w, w.wt, ["commit", "-q", "-m", "chore(demo): step 2 implement"]);
  commitFile(w, w.repo, "later.txt", "later\n", "feat: later");
  g(w, w.wt, ["merge", "-q", "--no-commit", "--no-ff", "main"]);
  leave(w, "id_ed25519");
  g(w, w.wt, ["add", "id_ed25519"]);
  g(w, w.wt, ["commit", "-q", "-m", "chore: merge main"]);
  assertSecretStop(w, [".env", "id_ed25519"]);
});

test("secret files: user git config cannot hide a file outside a nested run root", { skip }, () => {
  const w = world({ chain: anyChain, nest: "apps/widget" });
  g(w, w.repo, ["config", "diff.relative", "true"]);
  g(w, w.repo, ["config", "log.showSignature", "true"]);
  commitSecret(w, ".env.local");
  assertSecretStop(w, [".env.local"]);
});

test("secret files: the commits of a base that exists only locally are checked, and so is a branch without a base", { skip }, () => {
  const local = world({ chain: anyChain, start: false });
  commitSecret(local, ".env.local");
  g(local, local.repo, ["branch", "local-base", local.branch]);
  commitFile(local, local.wt, "a.txt", "a\n", "feat: a");
  assertSecretStop(local, [".env.local"], [...anyArgs, "--base", "local-base"]);
  assertSecretStop(local, [".env.local"], [...anyArgs, "--base", "missing"]);
});

test("secret files: an unreadable history stops the push", { skip }, () => {
  const w = world({ chain: anyChain });
  const probe = runScript(w, anyArgs).json;
  assert.equal(probe.pushed, true);
  const log = gitCalls(w).find((a) => a[0] === "log" && a.includes("--diff-filter=A"));
  commitFile(w, w.wt, "a.txt", "a\n", "feat: a");
  const before = remoteRef(w);
  const json = runScript(w, anyArgs, { env: { GIT_FAIL_PROBE: log.join(" ") } }).json;
  assert.equal(json.pushed, false);
  assert.match(json.reason, /^secret file check failed: /);
  assert.doesNotMatch(json.manual, /push/);
  assert.equal(remoteRef(w), before);
});

test("secret files: templates, similar names, ignored files and files of the base are published", { skip }, () => {
  const w = world({ chain: anyChain });
  commitSecret({ ...w, wt: w.repo }, ".env.test");
  g(w, w.repo, ["push", "-q", "origin", "main"]);
  g(w, w.wt, ["merge", "-q", "--no-ff", "-m", "chore: merge main", "main"]);
  fs.appendFileSync(path.join(w.wt, ".env.test"), "MORE=fake\n");
  fs.writeFileSync(path.join(w.wt, ".gitignore"), ".env.local\n");
  leave(w, ".env.local");
  commitSecret(w, ".env.sample");
  const files = [".env.example", ".env.template", "environment.js", "keyboard.keys", "src/env.js"];
  for (const file of files) leave(w, file);
  const json = runScript(w, anyArgs).json;
  assert.equal(json.pushed, true, JSON.stringify(json));
  assert.deepEqual(json.swept, [".env.example", ".env.template", ".env.test", ".gitignore", "environment.js", "keyboard.keys", "src/env.js"]);
  assert.equal(remoteRef(w), head(w));
});

for (const { id: chain } of chains) {
  const slowHook = (w, name) => fs.writeFileSync(path.join(w.repo, ".git/hooks", name), "#!/bin/sh\nsleep 1\n", { mode: 0o755 });
  const policy = (w, gitTimeoutMs) => writePolicy(w, { isolation: { require: true, gitTimeoutMs } });
  const args = ["demo", "--chain", chain];

  test(`${chain}: a slow pre-push hook fails under a low isolation.gitTimeoutMs and passes under a higher one`, { skip }, () => {
    const w = world({ chain });
    slowHook(w, "pre-push");
    policy(w, 300);
    const low = runScript(w, args).json;
    assert.notEqual(low.pushed, true);
    assert.match(low.reason, /^push failed/);
    policy(w, 10000);
    assert.equal(runScript(w, args).json.pushed, true);
  });

  test(`${chain}: a slow pre-commit hook fails the leftover commit under a low limit and passes under a higher one`, { skip }, () => {
    const w = world({ chain });
    slowHook(w, "pre-commit");
    fs.writeFileSync(path.join(w.root, "leftover.txt"), "x\n");
    policy(w, 300);
    const low = runScript(w, args).json;
    assert.equal(low.committed, false);
    assert.ok(low.commitError, JSON.stringify(low));
    policy(w, 10000);
    assert.equal(runScript(w, args).json.committed, true);
  });

  test(`${chain}: a non-integer isolation.gitTimeoutMs falls back to the default`, { skip }, () => {
    const w = world({ chain });
    slowHook(w, "pre-push");
    policy(w, "fast");
    const json = runScript(w, args).json;
    assert.equal(json.pushed, true, JSON.stringify(json));
  });
}
