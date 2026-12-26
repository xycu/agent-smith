// Tests for shared/scripts/open-pr.mjs. Each world is a real repository with a real bare remote and a real linked worktree
// (hermetic git, as in isolation.test.mjs), a `git` shim first on PATH that logs its argv and then runs the real git,
// and a /bin/sh fake `gh` (as in pr-comment.test.mjs) that logs its argv and answers from canned files.
//
// The remote: `remote.origin.url` is a github.com url, so `git remote get-url origin` (which the script parses for
// --repo) returns it, while `remote.origin.pushurl` points at the local bare repository, so the push lands there.
// `url.<base>.insteadOf` was not used: `git remote get-url` expands insteadOf and would print the local path.
// A fetch would use the github.com url, so the tests never fetch: remote-tracking refs come from pushes.
// Plain node: built-ins only.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { buildBody, markerFor, parseRepo, pathsToStage, prTitleFor, titleFor } from "../../../shared/scripts/open-pr.mjs";
import { removeTree } from "../../../shared/scripts/remove-tree.mjs";
import {
  SCRIPT, REAL_GIT, skip, dirs, tmpDir, GIT_SHIM, PR_URL, REPORT, CHANGE_MD, envFor, g, commitFile, world,
  writePolicy, setAnswers, runScript, readLog, gitCalls, ghCalls, WRITES, remoteRef, head, capturedBody,
  refuseWithoutWrites,
} from "../../../shared/test/open-pr-cases.mjs";

const SCRIPTS = path.dirname(SCRIPT);

after(() => {
  for (const d of dirs.splice(0)) removeTree(d);
});
const OLDER_GIT_SHIM = GIT_SHIM(REAL_GIT).replace("exec ", "case \"$*\" in *ahead-behind*) echo 'fatal: unknown field name: ahead-behind:HEAD' >&2; exit 128;; esac\nexec ");

function suppressAncestorEnumeration(w) {
  fs.writeFileSync(path.join(w.bin, "git"), GIT_SHIM(REAL_GIT).replace("exec ", 'if [ "$1" = for-each-ref ]; then exit 0; fi\nexec '));
}
const writeCalls = (w) => gitCalls(w).filter((a) => WRITES.has(a[0]));

// ---- push and create ----------------------------------------------------------------

test("create: the branch lands on the bare remote and gh pr create gets --repo, --head, --base, --title and --body-file", { skip }, () => {
  const w = world();
  const res = runScript(w);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.json.pushed, true, res.stdout);
  assert.equal(res.json.branch, "orchestrate/demo");
  assert.equal(res.json.remote, "origin");
  assert.equal(res.json.base, "main");
  assert.equal(res.json.committed, null);
  assert.equal(res.json.reason, null);
  assert.equal(res.json.manual, null);
  assert.deepEqual(res.json.pr, { action: "created", url: PR_URL, state: "OPEN", reason: null });
  assert.equal(remoteRef(w), head(w));
  const [list, create] = ghCalls(w);
  assert.deepEqual(list, ["pr", "list", "--repo", "acme/demo", "--head", "orchestrate/demo", "--state", "all", "--json", "number,url,state,isCrossRepository"]);
  assert.equal(create.length, 12);
  assert.deepEqual(create.slice(0, 11), ["pr", "create", "--repo", "acme/demo", "--head", "orchestrate/demo", "--base", "main", "--title", "chore(demo): Demo title", "--body-file"]);
  assert.equal(ghCalls(w).length, 2);
  const push = gitCalls(w).filter((a) => a[0] === "push");
  assert.deepEqual(push, [["push", "origin", "refs/heads/orchestrate/demo:refs/heads/orchestrate/demo"]]);
  const body = capturedBody(w);
  assert.ok(body.startsWith(`${markerFor("demo")}\n\n# Run report: demo\n`), body);
  assert.ok(body.includes("Goal: ship it for @​alice"));
  assert.ok(body.includes("Outcome: done"));
  assert.ok(!body.includes("|"), "no table row in the body");
  assert.ok(!body.includes("Steps: 1"));
});

test("a second run creates nothing: the open pull request is existing and the push is a no-op", { skip }, () => {
  const w = world();
  assert.equal(runScript(w).json.pr.action, "created");
  setAnswers(w, { "pr-list": { out: JSON.stringify([{ number: 7, url: PR_URL, state: "OPEN" }]) } });
  const res = runScript(w);
  assert.equal(res.json.pushed, true);
  assert.equal(res.json.committed, null);
  assert.deepEqual(res.json.pr, { action: "existing", url: PR_URL, state: "OPEN", reason: null });
  assert.equal(ghCalls(w).filter((a) => a[1] === "create").length, 1, "only the first run created");
  assert.equal(remoteRef(w), head(w));
});

test("--draft adds --draft to gh pr create, and only then", { skip }, () => {
  const w = world();
  runScript(w, ["demo", "--draft"]);
  const create = ghCalls(w).find((a) => a[1] === "create");
  assert.equal(create.at(-1), "--draft");
});

// ---- base ---------------------------------------------------------------------------

test("base: the pushed feature branch the run was branched from, unchanged on a second run", { skip }, () => {
  const w = world({ feature: true });
  const res = runScript(w);
  assert.equal(res.json.base, "feature/x", res.stdout);
  assert.equal(res.json.pushed, true);
  assert.equal(ghCalls(w).find((a) => a[1] === "create")[7], "feature/x");
  // The run branch is now on the remote (refs/remotes/origin/orchestrate/demo exists): it is not a base candidate.
  assert.ok(g(w, w.wt, ["for-each-ref", "--format=%(refname)", "refs/remotes/origin/orchestrate/"]).includes("orchestrate/demo"));
  setAnswers(w, { "pr-list": { out: JSON.stringify([{ number: 7, url: PR_URL, state: "OPEN" }]) } });
  assert.equal(runScript(w).json.base, "feature/x");
});

test("base: a tie goes to the branch origin/HEAD points to, and --base wins over the search", { skip }, () => {
  const w = world();
  g(w, w.repo, ["push", "-q", "origin", "main:refs/heads/aaa-copy"]);
  assert.equal(runScript(w).json.base, "main");
  const forced = world();
  g(forced, forced.repo, ["push", "-q", "origin", "main:refs/heads/release"]);
  const res = runScript(forced, ["demo", "--base", "release"]);
  assert.equal(res.json.base, "release");
  assert.equal(ghCalls(forced).find((a) => a[1] === "create")[7], "release");
});

function assertPublishedBase(w, base, env = {}) {
  const res = runScript(w, undefined, { env: { GIT_ALLOW_PROTOCOL: "file", ...env } });
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.json.base, base, res.stdout);
  assert.equal(res.json.pr.action, "created", res.stdout);
  const create = ghCalls(w).find(([cmd, sub]) => cmd === "pr" && sub === "create");
  assert.deepEqual(create.slice(6, 8), ["--base", base]);
  assert.equal(gitCalls(w).some(([cmd]) => cmd === "fetch"), false);
  assert.equal(ghCalls(w).some(([cmd, sub]) => cmd === "repo" && sub === "view"), false);
}

for (const [scenario, staleTip, oldGit, failComparison, base] of [
  ["tied", "main", false, false, "main"],
  ["tied on older Git", "main", true, false, "main"],
  ["closer", "main^", false, false, "main"],
  ["unavailable for comparison", "main", false, true, "stale"],
]) {
  test(`base: the advanced default is ${scenario} against a stale ancestor`, { skip }, () => {
    const w = world({ advanceBeforeFork: staleTip === "main^" });
    g(w, w.repo, ["push", "-q", "origin", `${staleTip}:refs/heads/stale`]);
    commitFile(w, w.repo, "advance.txt", "advance\n", "feat: advance main");
    g(w, w.repo, ["push", "-q", "origin", "main"]);
    const compareDefault = ["rev-list", "--count", "refs/remotes/origin/main..HEAD"];
    assert.equal(g(w, w.wt, compareDefault), "1");
    assert.equal(g(w, w.wt, ["rev-list", "--count", "HEAD..refs/remotes/origin/main"]), "1");
    assert.equal(g(w, w.wt, ["rev-list", "--count", "refs/remotes/origin/stale..HEAD"]), staleTip === "main^" ? "2" : "1");
    if (oldGit) fs.writeFileSync(path.join(w.bin, "git"), OLDER_GIT_SHIM, { mode: 0o755 });

    assertPublishedBase(w, base, failComparison ? { GIT_FAIL_PROBE: compareDefault.join(" ") } : {});
    const comparisons = gitCalls(w).filter(([cmd, flag, range]) =>
      cmd === compareDefault[0] && flag === compareDefault[1] && range === compareDefault[2]);
    assert.equal(comparisons.length, failComparison ? 1 : 2, "compare the fetched default, then count ahead only if chosen");
  });
}

for (const [scenario, configured, base] of [
  ["shipped policy", null, "main"],
  ["custom policy order", ["develop", "main"], "develop"],
  ["alphabetical fallback", ["master"], "archive-2025"],
]) {
  test(`base: a tie without remote HEAD follows ${scenario}`, { skip }, () => {
    const w = world();
    g(w, w.repo, ["push", "-q", "origin", "main:refs/heads/develop", "main:refs/heads/archive-2025"]);
    if (configured) writePolicy(w, { isolation: { defaultBranches: configured } });

    assertPublishedBase(w, base, { GIT_FAIL_PROBE: "symbolic-ref -q refs/remotes/origin/HEAD" });
  });
}

test("base: a pushed feature ancestor remains closer than a diverged default", { skip }, () => {
  const w = world({ feature: true });
  commitFile(w, w.repo, "advance.txt", "advance\n", "feat: advance main");
  g(w, w.repo, ["push", "-q", "origin", "main"]);
  const compareDefault = ["rev-list", "--count", "refs/remotes/origin/main..HEAD"];
  assert.equal(g(w, w.wt, compareDefault), "3");
  assert.equal(g(w, w.wt, ["rev-list", "--count", "HEAD..refs/remotes/origin/main"]), "1");
  assert.equal(g(w, w.wt, ["rev-list", "--count", "refs/remotes/origin/feature/x..HEAD"]), "1");

  assertPublishedBase(w, "feature/x");
  assert.ok(gitCalls(w).some((args) => args.join(" ") === compareDefault.join(" ")));
});

test("base: older Git discards an ancestor whose comparison fails", { skip }, () => {
  const w = world();
  g(w, w.repo, ["push", "-q", "origin", "main:refs/heads/aaa-copy"]);
  fs.writeFileSync(path.join(w.bin, "git"), OLDER_GIT_SHIM, { mode: 0o755 });
  const probe = "rev-list --count refs/remotes/origin/aaa-copy..HEAD";

  assertPublishedBase(w, "main", { GIT_FAIL_PROBE: probe });
  assert.ok(gitCalls(w).some((args) => args.join(" ") === probe));
});

test("base: one for-each-ref call finds and counts the ancestors, with no git process per remote branch", { skip }, () => {
  const w = world({ feature: true });
  for (const n of [1, 2, 3]) g(w, w.repo, ["push", "-q", "origin", `main:refs/heads/copy-${n}`]);
  assert.equal(runScript(w).json.base, "feature/x");
  const calls = gitCalls(w);
  assert.equal(calls.filter((a) => a[0] === "for-each-ref").length, 1, JSON.stringify(calls));
  assert.equal(calls.filter((a) => a[0] === "merge-base").length, 0);
  assert.equal(calls.filter((a) => a[0] === "rev-list").length, 1, "only the ahead count of the chosen base");
});

test("base: a git without %(ahead-behind) falls back to one rev-list per ancestor and picks the same base", { skip }, () => {
  const w = world({ feature: true });
  g(w, w.repo, ["push", "-q", "origin", "main:refs/heads/aaa-copy"]);
  fs.writeFileSync(path.join(w.bin, "git"), OLDER_GIT_SHIM, { mode: 0o755 });
  assert.equal(runScript(w).json.base, "feature/x");
  const merged = gitCalls(w).filter((a) => a[0] === "for-each-ref" && a.includes("--merged"));
  assert.equal(merged.length, 2, "the rejected call, then the plain one");
  assert.equal(gitCalls(w).filter((a) => a[0] === "merge-base").length, 0);
  const tie = world();
  g(tie, tie.repo, ["push", "-q", "origin", "main:refs/heads/aaa-copy"]);
  fs.writeFileSync(path.join(tie.bin, "git"), OLDER_GIT_SHIM, { mode: 0o755 });
  assert.equal(runScript(tie).json.base, "main", "a tie still goes to origin/HEAD");
});

test("base: a remote branch the run does not descend from is never picked", { skip }, () => {
  const w = world();
  g(w, w.repo, ["checkout", "-q", "-b", "other"]);
  commitFile(w, w.repo, "other.txt", "o\n", "feat: other");
  g(w, w.repo, ["push", "-q", "origin", "other"]);
  assert.equal(runScript(w).json.base, "main");
});

// ---- PR skips -------------------------------------------------------------------------

test("a remote url not on github.com skips the pull request and still pushes", { skip }, () => {
  for (const url of ["https://gitlab.com/acme/demo.git", "not a url"]) {
    const w = world({ url });
    const res = runScript(w);
    assert.equal(res.json.pushed, true, `${url}: ${res.stdout}`);
    assert.equal(remoteRef(w), head(w));
    assert.equal(res.json.pr.action, "skipped");
    assert.match(res.json.pr.reason, /not a github\.com repository/);
    assert.deepEqual(ghCalls(w), [], url);
  }
});

test("a MERGED or CLOSED pull request creates nothing, and the push happens", { skip }, () => {
  for (const state of ["MERGED", "CLOSED"]) {
    const w = world();
    setAnswers(w, { "pr-list": { out: JSON.stringify([{ number: 7, url: PR_URL, state }]) } });
    const res = runScript(w);
    assert.equal(res.json.pushed, true);
    assert.equal(remoteRef(w), head(w));
    assert.deepEqual(res.json.pr, { action: "skipped", url: PR_URL, state, reason: `pull request is ${state}` });
    assert.equal(ghCalls(w).length, 1, state);
    assert.equal(res.json.manual, null);
  }
});

test("fork pull requests with the run branch name are ignored and the run creates its own", { skip }, () => {
  const fork = "https://github.com/fork/demo/pull/9";
  for (const state of ["OPEN", "CLOSED", "MERGED"]) {
    const w = world();
    setAnswers(w, { "pr-list": { out: JSON.stringify([{ number: 9, url: fork, state, isCrossRepository: true }]) } });
    const res = runScript(w);
    assert.equal(res.json.pushed, true, res.stdout);
    assert.equal(remoteRef(w), head(w));
    assert.deepEqual(res.json.pr, { action: "created", url: PR_URL, state: "OPEN", reason: null }, state);
    assert.equal(ghCalls(w).filter((a) => a[1] === "create").length, 1, state);
  }
  const w = world();
  setAnswers(w, { "pr-list": { out: JSON.stringify([
    { number: 9, url: fork, state: "OPEN", isCrossRepository: true },
    { number: 7, url: PR_URL, state: "OPEN", isCrossRepository: false },
  ]) } });
  const res = runScript(w);
  assert.deepEqual(res.json.pr, { action: "existing", url: PR_URL, state: "OPEN", reason: null });
  assert.equal(ghCalls(w).filter((a) => a[1] === "create").length, 0);
});

test("gh missing gives pushed: true and a pull request skip with the manual command", { skip }, () => {
  const w = world({ withGh: false });
  const res = runScript(w, ["demo"], { onlyBin: true });
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.json.pushed, true, res.stdout);
  assert.equal(res.json.pr.action, "skipped");
  assert.equal(res.json.pr.reason, "gh is not installed");
  assert.match(res.json.manual, /^gh pr create --repo 'acme\/demo' --head 'orchestrate\/demo' --base 'main'/);
});

test("gh failures: not authenticated, a failed create and unexpected output are pull request skips", { skip }, () => {
  const cases = [
    { answers: { "pr-list": { code: 4, err: "To get started with GitHub CLI, please run:  gh auth login\n" } }, reason: /^gh is not authenticated$/ },
    { answers: { "pr-list": { out: "not json" } }, reason: /^unexpected gh output$/ },
    { answers: { "pr-create": { code: 1, err: "GraphQL: No commits between main and orchestrate/demo\n" } }, reason: /^gh pr create failed: GraphQL: No commits/ },
    { answers: { "pr-create": { out: "\n" } }, reason: /^gh pr create failed: unexpected gh output$/ },
  ];
  for (const c of cases) {
    const w = world();
    setAnswers(w, c.answers);
    const res = runScript(w);
    assert.equal(res.json.pushed, true);
    assert.equal(res.json.pr.action, "skipped");
    assert.match(res.json.pr.reason, c.reason);
  }
});

// ---- no push --------------------------------------------------------------------------

test("no commits ahead pushes nothing and commits nothing", { skip }, () => {
  const w = world({ start: false });
  const before = head(w);
  const res = runScript(w);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.json.pushed, false);
  assert.equal(res.json.reason, "no commits on the run branch");
  assert.equal(res.json.manual, "nothing to push: no commit beyond main", "pushed: false always carries a manual text");
  assert.equal(res.json.committed, null);
  assert.equal(head(w), before);
  assert.notEqual(g(w, w.wt, ["status", "--porcelain"]), "", "the copied change folder stays uncommitted");
  assert.equal(remoteRef(w), null);
  assert.deepEqual(writeCalls(w), []);
  assert.deepEqual(ghCalls(w), []);
});

test("main checkout, detached HEAD, wrong branch prefix and no git skip before any write", { skip }, () => {
  const main = world();
  const inMain = runScript(main, ["demo"], { cwd: main.repo });
  assert.match(inMain.json.reason, /^run is not isolated: this is the main checkout/);

  const detached = world();
  g(detached, detached.wt, ["checkout", "-q", "--detach"]);
  writeOperationFile(detached, "rebase-merge/head-name", `refs/heads/${detached.branch}\n`);
  const detachedResult = refuseWithoutWrites(detached);
  assert.match(detachedResult.reason, /^run is not isolated: HEAD is detached$/);
  assert.equal(detachedResult.committed, null);
  assert.equal(detachedResult.commit, null);
  assert.equal(detachedResult.commitError, null);
  assert.equal(detachedResult.swept, null);
  assert.ok(gitCalls(detached).every((args) => !args.includes("--git-path") && !args.includes("--unmerged")));

  const other = world();
  assert.match(runScript(other, ["other"]).json.reason, /^run is not isolated: HEAD is on orchestrate\/demo, not orchestrate\/other$/);

  const prefix = world();
  g(prefix, prefix.wt, ["checkout", "-q", "-b", "feature/demo"]);
  assert.match(runScript(prefix).json.reason, /HEAD is on feature\/demo/);

  const plain = world();
  const outside = tmpDir("as-opr-plain-");
  assert.match(runScript(plain, ["demo"], { cwd: outside }).json.reason, /^run is not isolated: not a git work tree$/);

  for (const w of [main, detached, other, prefix, plain]) {
    assert.deepEqual(writeCalls(w), []);
    assert.deepEqual(ghCalls(w), []);
    assert.equal(remoteRef(w), null);
  }
  const res = runScript(other, ["other"]);
  assert.equal(res.json.pushed, false);
  assert.equal(res.json.pr.action, "skipped");
  assert.match(res.json.manual, /run worktree on orchestrate\/other/);
});

test("no remote of the given name is a skip that names it", { skip }, () => {
  const w = world();
  const res = runScript(w, ["demo", "--remote", "upstream"]);
  assert.equal(res.json.pushed, false);
  assert.equal(res.json.reason, "no remote upstream");
  assert.deepEqual(writeCalls(w), []);
});

test("a diverged remote branch gives pushed: false with git's line, and no force", { skip }, () => {
  const w = world();
  const tree = g(w, w.repo, ["rev-parse", "HEAD^{tree}"]);
  const stray = g(w, w.repo, ["commit-tree", tree, "-p", "HEAD", "-m", "stray"]);
  g(w, w.repo, ["push", "-q", "origin", `${stray}:refs/heads/orchestrate/demo`]);
  const res = runScript(w);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.json.pushed, false, res.stdout);
  assert.match(res.json.reason, /^push failed: /);
  assert.equal(remoteRef(w), stray, "the remote branch is untouched");
  assert.equal(gitCalls(w).filter((a) => a[0] === "push").length, 1, "no second push");
  assert.match(res.json.manual, /push 'origin' 'refs\/heads\/orchestrate\/demo:refs\/heads\/orchestrate\/demo'/);
  assert.deepEqual(ghCalls(w), []);
});

// ---- leftover commit ------------------------------------------------------------------

test("leftover edits are committed once as the final run state and pushed", { skip }, () => {
  const w = world();
  fs.appendFileSync(path.join(w.wt, "context/changes/demo/orchestrate/report.md"), "late line\n");
  fs.writeFileSync(path.join(w.wt, "context/changes/demo/orchestrate/meta.json"), "{}\n");
  const res = runScript(w);
  assert.equal(res.json.committed, true, res.stdout);
  assert.equal(res.json.commit, head(w));
  assert.deepEqual(res.json.swept, [], "a report-only leftover holds nothing outside the change folder");
  assert.equal(g(w, w.wt, ["log", "-1", "--format=%s"]), "chore(demo): final run state");
  assert.equal(g(w, w.wt, ["status", "--porcelain"]), "");
  assert.equal(remoteRef(w), head(w));
  setAnswers(w, { "pr-list": { out: JSON.stringify([{ number: 7, url: PR_URL, state: "OPEN" }]) } });
  const none = runScript(w).json;
  assert.equal(none.committed, null);
  assert.equal(none.swept, null);
  assert.equal(g(w, w.wt, ["log", "--format=%s"]).split("\n").filter((s) => s === "chore(demo): final run state").length, 1);
});

function gitPath(w, name) {
  return g(w, w.wt, ["rev-parse", "--path-format=absolute", "--git-path", name]);
}

function writeOperationFile(w, name, content) {
  const file = gitPath(w, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function unsafePublicationSnapshot(w) {
  const read = (file) => fs.existsSync(file) ? fs.readFileSync(file) : null;
  const markers = ["MERGE_HEAD", "MERGE_MODE", "MERGE_MSG", "AUTO_MERGE", "REVERT_HEAD", "CHERRY_PICK_HEAD",
    "rebase-merge/head-name", "rebase-apply/head-name", "sequencer/todo"];
  return {
    head: head(w),
    index: fs.readFileSync(gitPath(w, "index")),
    file: fs.readFileSync(path.join(w.wt, "README.md")),
    operations: markers.map((name) => read(gitPath(w, name))),
  };
}

function assertGuardedPublication(w, diagnostic, env) {
  const before = unsafePublicationSnapshot(w);
  const res = runScript(w, [w.id], { env });
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.json.committed, false, res.stdout);
  assert.equal(res.json.commit, null);
  assert.equal(res.json.swept, null);
  assert.match(res.json.commitError, diagnostic);
  assert.deepEqual(unsafePublicationSnapshot(w), before);
  assert.equal(res.json.pushed, true, res.stdout);
  assert.equal(remoteRef(w), before.head);
  assert.equal(res.json.pr.action, "created");
  assert.deepEqual(ghCalls(w).map((args) => args.slice(0, 2)), [["pr", "list"], ["pr", "create"]]);
  const ref = `refs/heads/${w.branch}`;
  assert.deepEqual(writeCalls(w), [["push", "origin", `${ref}:${ref}`]]);
  assert.ok(gitCalls(w).every((args) => args[0] !== "status"));
}

for (const [operation, marker] of [
  ["merge", "MERGE_HEAD"], ["cherry-pick", "CHERRY_PICK_HEAD"], ["revert", "REVERT_HEAD"], ["stash", null],
]) {
  test(`an unfinished ${operation} preserves the conflict and publishes only existing commits`, { skip }, () => {
    const w = world({ nest: marker === null ? "apps/widget" : null });
    let args;
    if (marker === null) {
      fs.writeFileSync(path.join(w.wt, "README.md"), "stashed changes\n");
      g(w, w.wt, ["stash", "push", "--", "README.md"]);
      args = ["stash", "apply"];
    } else {
      commitFile(w, w.repo, "README.md", "upstream changes\n", "fix: upstream edit");
      args = [operation, ...(operation === "revert" ? ["--no-edit"] : []), g(w, w.repo, ["rev-parse", "HEAD"])];
    }
    commitFile(w, w.wt, "README.md", "run changes\n", "fix: run edit");
    const failed = spawnSync(REAL_GIT, args, { cwd: w.wt, encoding: "utf8", env: envFor(w) });
    assert.equal(failed.status, 1, failed.stdout + failed.stderr);
    assert.match(g(w, w.wt, ["ls-files", "--unmerged"]), /README\.md/);
    if (marker !== null) assert.ok(fs.existsSync(gitPath(w, marker)));
    assertGuardedPublication(w, marker === null ? /index holds unmerged entries/ : new RegExp(marker),
      marker === null ? { GIT_LITERAL_PATHSPECS: "1" } : {});
    assert.equal(g(w, w.wt, ["--git-dir", w.bare, "show", `refs/heads/${w.branch}:README.md`]), "run changes");
  });
}

for (const [marker, file] of [
  ["MERGE_HEAD", "MERGE_HEAD"], ["rebase-merge", "rebase-merge/head-name"],
  ["rebase-apply", "rebase-apply/head-name"], ["sequencer", "sequencer/todo"],
]) {
  test(`${marker} blocks the leftover check even with a resolved or clean index`, { skip }, () => {
    const w = world();
    writeOperationFile(w, file, `${head(w)}\n`);
    if (marker === "MERGE_HEAD") {
      fs.writeFileSync(path.join(w.wt, "README.md"), "resolved work\n");
      g(w, w.wt, ["add", "README.md"]);
    }
    assert.equal(g(w, w.wt, ["ls-files", "--unmerged"]), "");
    assertGuardedPublication(w, new RegExp(marker));
    assert.ok(gitCalls(w).every((args) => !args.includes("--unmerged")));
  });
}

for (const [probe, diagnostic] of [
  ["rev-parse --path-format=absolute --git-path MERGE_HEAD", /Cannot verify MERGE_HEAD with git rev-parse/],
  ["--no-literal-pathspecs ls-files --unmerged -z -- :/", /Cannot verify the index with git ls-files --unmerged/],
]) {
  test(`failure of ${probe} preserves local state and publishes existing commits`, { skip }, () => {
    const w = world();
    fs.writeFileSync(path.join(w.wt, "README.md"), "unstaged changes\n");
    assertGuardedPublication(w, diagnostic, { GIT_FAIL_PROBE: probe });
  });
}

test("a successful Git probe with an unusable marker path blocks the leftover commit", { skip }, () => {
  const w = world();
  fs.mkdirSync(path.join(w.base, "metadata-\uFFFD"));
  fs.writeFileSync(path.join(w.wt, "README.md"), "unstaged changes\n");
  assertGuardedPublication(w, /Cannot inspect MERGE_HEAD/, { GIT_PROBE_ROOT: w.base });
});

test("swept names the code a leftover commit holds outside the change folder", { skip }, () => {
  const w = world();
  fs.appendFileSync(path.join(w.wt, "context/changes/demo/orchestrate/report.md"), "late line\n");
  fs.mkdirSync(path.join(w.wt, "src"), { recursive: true });
  fs.writeFileSync(path.join(w.wt, "src/x.js"), "export const x = 1;\n");
  const res = runScript(w);
  assert.equal(res.json.committed, true, res.stdout);
  assert.deepEqual(res.json.swept, ["src/x.js"]);
});

test("swept leaves out both sides of a staged archive move of the change folder", { skip }, () => {
  const w = world();
  fs.mkdirSync(path.join(w.wt, "context/archive"), { recursive: true });
  g(w, w.wt, ["mv", "context/changes/demo", "context/archive/2026-11-09-demo"]);
  const res = runScript(w, ["demo", "--report", path.join(w.wt, "context/archive/2026-11-09-demo/orchestrate/report.md")]);
  assert.equal(res.json.committed, true, res.stdout);
  assert.deepEqual(res.json.swept, []);
});

test("the leftover commit carries the Orchestrate trailer by default, none with coAuthor null, none with a malformed value", { skip }, () => {
  const TRAILER = "Co-Authored-By: Orchestrate <orchestrate@ksycki.pl>";
  const cases = [
    [undefined, TRAILER], [null, null], [{ name: "", email: "a@b" }, null], ["Orchestrate", null],
    // merged into the default as the router's deepMerge does
    [{ name: "Someone" }, "Co-Authored-By: Someone <orchestrate@ksycki.pl>"],
  ];
  for (const [override, want] of cases) {
    const w = world();
    if (override !== undefined) {
      const file = path.join(w.wt, "context/foundation/orchestrate-policy.json");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ coAuthor: override }));
    }
    fs.appendFileSync(path.join(w.wt, "context/changes/demo/orchestrate/report.md"), "late line\n");
    const res = runScript(w);
    assert.equal(res.json.committed, true, `${JSON.stringify(override)}: ${res.stdout}`);
    assert.equal(res.json.pushed, true);
    const body = g(w, w.wt, ["log", "-1", "--format=%B"]);
    assert.equal(body, want ? `chore(demo): final run state\n\n${want}` : "chore(demo): final run state", JSON.stringify(override));
  }
});

test("a failing pre-commit hook gives committed: false, unstages its add, and the branch still pushes", { skip }, () => {
  const w = world();
  const hook = path.join(w.repo, ".git/hooks/pre-commit");
  fs.writeFileSync(hook, "#!/bin/sh\necho 'hook says no' >&2\nexit 1\n", { mode: 0o755 });
  fs.appendFileSync(path.join(w.wt, "context/changes/demo/orchestrate/report.md"), "late line\n");
  const before = head(w);
  const res = runScript(w);
  assert.equal(res.json.committed, false, res.stdout);
  assert.equal(res.json.commit, null);
  assert.match(res.json.commitError, /hook says no/);
  assert.equal(head(w), before);
  assert.equal(g(w, w.wt, ["diff", "--cached", "--name-only"]), "", "the add was undone");
  assert.notEqual(g(w, w.wt, ["status", "--porcelain"]), "");
  assert.equal(res.json.pushed, true);
  assert.equal(remoteRef(w), before);
});

test("a failed leftover commit unstages only its own add: an entry staged before the script stays staged", { skip }, () => {
  const w = world();
  const hook = path.join(w.repo, ".git/hooks/pre-commit");
  fs.writeFileSync(hook, "#!/bin/sh\necho 'hook says no' >&2\nexit 1\n", { mode: 0o755 });
  fs.writeFileSync(path.join(w.wt, "unrelated.txt"), "staged by a human\n");
  g(w, w.wt, ["add", "--", "unrelated.txt"]);
  fs.appendFileSync(path.join(w.wt, "context/changes/demo/orchestrate/report.md"), "late line\n");
  fs.writeFileSync(path.join(w.wt, "context/changes/demo/orchestrate/meta.json"), "{}\n");
  const before = head(w);
  const res = runScript(w, ["demo"], { cwd: path.join(w.wt, "context") });
  assert.equal(res.json.committed, false, res.stdout);
  assert.match(res.json.commitError, /hook says no/);
  assert.equal(head(w), before);
  assert.equal(g(w, w.wt, ["diff", "--cached", "--name-only"]), "unrelated.txt", "the earlier staged entry stays staged");
  const status = spawnSync(REAL_GIT, ["status", "--porcelain", "--untracked-files=all"], { cwd: w.wt, encoding: "utf8", env: envFor(w) });
  assert.deepEqual(status.stdout.split("\n").filter(Boolean).sort(), [
    " M context/changes/demo/orchestrate/report.md",
    "?? context/changes/demo/orchestrate/meta.json",
    "A  unrelated.txt",
  ]);
  assert.equal(res.json.pushed, true);
});

test("failed git add unstages its partial changes and preserves the earlier index entry", { skip }, () => {
  const w = world();
  const leftover = path.join(w.wt, "README.md");
  fs.writeFileSync(path.join(w.wt, "unrelated.txt"), "staged earlier\n");
  g(w, w.wt, ["add", "--", "unrelated.txt"]);
  fs.writeFileSync(leftover, "leftover edit\n");
  const before = head(w);
  const res = runScript(w, [w.id], { env: { OPEN_PR_FAIL_ADD_AFTER_STAGING: "1" } });
  assert.equal(res.json.committed, false, res.stdout);
  assert.match(res.json.commitError, /injected add failure/);
  assert.equal(head(w), before);
  assert.equal(g(w, w.wt, ["diff", "--cached", "--name-only"]), "unrelated.txt");
  assert.equal(g(w, w.wt, ["show", ":unrelated.txt"]), "staged earlier");
  assert.equal(g(w, w.wt, ["diff", "--name-only"]), "README.md");
  assert.equal(fs.readFileSync(leftover, "utf8"), "leftover edit\n");
});

test("pathsToStage: a worktree rename adds both paths and consumes the source field", () => {
  const z = [" R new dir/destination.txt", " M source.txt", " M later.txt", ""].join("\0");
  assert.deepEqual(pathsToStage(z), ["new dir/destination.txt", " M source.txt", "later.txt"]);
});

test("pathsToStage: the worktree column decides, untracked and renamed entries included", () => {
  const z = ["M  staged.txt", " M edited.txt", "?? new dir/file.txt", "MM both.txt", "R  new.txt", "old.txt", "RM moved.txt", "was.txt", " D gone.txt", ""].join("\0");
  assert.deepEqual(pathsToStage(z), ["edited.txt", "new dir/file.txt", "both.txt", "moved.txt", "gone.txt"]);
  assert.deepEqual(pathsToStage(""), []);
});

test("--report names the archived report and its change folder holds the title", { skip }, () => {
  const w = world();
  const archived = path.join(w.wt, "context/archive/2026-11-09-demo");
  fs.mkdirSync(path.join(archived, "orchestrate"), { recursive: true });
  fs.writeFileSync(path.join(archived, "change.md"), CHANGE_MD.replace("Demo title", "Archived title"));
  fs.writeFileSync(path.join(archived, "orchestrate/report.md"), REPORT.replace("Outcome: done", "Outcome: archived"));
  const res = runScript(w, ["demo", "--report", path.join(archived, "orchestrate/report.md")]);
  assert.equal(res.json.committed, true);
  const create = ghCalls(w).find((a) => a[1] === "create");
  assert.equal(create[9], "chore(demo): Archived title");
  assert.ok(capturedBody(w).includes("Outcome: archived"));
});

test("body: marker, header lines only, mentions neutralized, emails kept, missing report named", () => {
  const body = buildBody("demo", "# Run report: demo\n\nGoal: ask @alice (@bob) mail a@b.com\nOutcome: done\n\n| # |\n| 1 |\n", "r.md");
  assert.equal(body, `${markerFor("demo")}\n\n# Run report: demo\n\nGoal: ask @​alice (@​bob) mail a@b.com\nOutcome: done\n`);
  assert.equal(buildBody("demo", null, "x/report.md"), `${markerFor("demo")}\n\nRun report not found: x/report.md\n`);
  assert.match(buildBody("demo", "# Run report: other\n", "x/report.md"), /Run report not found/);
  assert.equal(markerFor("demo"), "<!-- orchestrate:pr change=demo -->");
});

test("body: the cap keeps 60000 code units, names the omitted count and never splits a pair", () => {
  const long = buildBody("demo", `# Run report: demo\nGoal: ${"a".repeat(70000)}\n`, "r");
  const m = /\n\nReport truncated: (\d+) characters omitted\.$/.exec(long);
  assert.ok(m);
  assert.equal(long.slice(0, m.index).length, 60000);
  const prefix = `${markerFor("demo")}\n\n# Run report: demo\nGoal: `.length;
  const pad = (60000 - prefix) % 2 === 0 ? "x" : "";
  const emoji = buildBody("demo", `# Run report: demo\nGoal: ${pad}${"\u{1F600}".repeat(40000)}\n`, "r");
  const kept = emoji.replace(/\n\nReport truncated: \d+ characters omitted\.$/, "");
  assert.equal(kept.length, 59999);
  assert.doesNotMatch(emoji, /[\ud800-\udbff](?![\udc00-\udfff])/);
});

test("title: frontmatter title, quotes stripped, else the id", () => {
  assert.equal(titleFor("demo", CHANGE_MD), "Demo title");
  assert.equal(titleFor("demo", "---\ntitle: \"Quoted\"\n---\n"), "Quoted");
  assert.equal(titleFor("demo", "---\ntitle:\n---\n"), "demo");
  assert.equal(titleFor("demo", "title: not frontmatter\n"), "demo");
  assert.equal(titleFor("demo", null), "demo");
});

test("title: control characters become spaces and a controls-only title falls back to the id", () => {
  assert.equal(titleFor("demo", '---\ntitle: "A\u0000B\tC\u001fD\u007fE"\n---\n'), "A B C D E");
  assert.equal(titleFor("demo", '---\ntitle: "\u0000\u001f\u007f"\n---\n'), "demo");
});

test("run PR title: the highest-ranked type of the run commits, bookkeeping only gives chore", { skip }, () => {
  const w = world();
  commitFile(w, w.wt, "src/a.txt", "a\n", "fix(demo): repair a");
  const res = runScript(w);
  assert.equal(res.json.pr.action, "created", res.stdout);
  assert.equal(ghCalls(w).find((a) => a[1] === "create")[9], "fix(demo): Demo title");
});

test("run PR title: if the git log of the subjects fails the title is the untyped titleFor result", { skip }, () => {
  const w = world();
  fs.writeFileSync(path.join(w.bin, "git"), `#!/bin/sh\ncase "$1 $2" in "log --format=%s") exit 1;; esac\nexec "${REAL_GIT}" "$@"\n`, { mode: 0o755 });
  const res = runScript(w);
  assert.equal(res.json.pr.action, "created", res.stdout);
  assert.equal(ghCalls(w).find((a) => a[1] === "create")[9], "Demo title");
});

test("prTitleFor: rank, bang, ignored subjects, chore fallback, lint-valid results", () => {
  const t = (subjects) => prTitleFor("demo", CHANGE_MD, subjects);
  assert.equal(t(["chore(demo): a", "feat(demo): b"]), "feat(demo): Demo title");
  assert.equal(t(["docs(demo): a", "fix(demo): b"]), "fix(demo): Demo title");
  assert.equal(t(["chore(demo): a"]), "chore(demo): Demo title");
  assert.equal(t(["chore(demo): a", "feat(demo)!: b"]), "feat(demo)!: Demo title");
  assert.equal(t(["feat(demo): a", "feat(demo)!: b"]), "feat(demo): Demo title");
  assert.equal(t(["fix(demo)!: a", "feat(demo): b"]), "feat(demo): Demo title");
  assert.equal(t(["Merge branch 'main' into x", 'Revert "feat: x"', "wip", "feat:x", "feature: y", ""]), "chore(demo): Demo title");
  assert.equal(t([]), "chore(demo): Demo title");
  assert.equal(prTitleFor("demo", null, ["fix: x"]), "fix(demo): demo");
  const long = prTitleFor("demo", `---\ntitle: ${"x".repeat(300)}\n---\n`, ["feat(demo)!: b"]);
  assert.equal(long.length, 256);
  assert.ok(long.startsWith("feat(demo)!: xxx"), long);
});

test("repo: https, ssh and scp forms of github.com parse; other hosts and garbage do not", () => {
  assert.equal(parseRepo("https://github.com/acme/demo.git"), "acme/demo");
  assert.equal(parseRepo("https://github.com/acme/demo"), "acme/demo");
  assert.equal(parseRepo("https://x-access-token@github.com/acme/demo.git"), "acme/demo");
  assert.equal(parseRepo("git@github.com:acme/demo.git"), "acme/demo");
  assert.equal(parseRepo("ssh://git@github.com/acme/demo.git"), "acme/demo");
  assert.equal(parseRepo("https://gitlab.com/acme/demo.git"), null);
  assert.equal(parseRepo("git@ghe.example.com:acme/demo.git"), null);
  assert.equal(parseRepo("/tmp/remote.git"), null);
  assert.equal(parseRepo("not a url"), null);
});

test("repo: GitHub host matching ignores case and preserves owner and repository case", () => {
  assert.equal(parseRepo("https://GitHub.COM/Acme/Demo.git"), "Acme/Demo");
});

// ---- usage ----------------------------------------------------------------------------

test("usage errors exit 2 with no JSON on stdout", { skip }, () => {
  const w = world();
  const cases = {
    "missing id": [],
    "bad id": ["Bad Id"],
    "id of 101 characters": ["a".repeat(101)],
    "unknown flag": ["demo", "--force"],
    "bad chain": ["demo", "--chain", "other"],
    "chain without value": ["demo", "--chain"],
    "bad remote": ["demo", "--remote", "-x"],
    "bad base": ["demo", "--base", "a..b"],
    "zero timeout": ["demo", "--timeout-ms", "0"],
    "report not named report.md": ["demo", "--report", "notes.md"],
    "second positional": ["demo", "extra"],
  };
  for (const [name, args] of Object.entries(cases)) {
    const res = runScript(w, args);
    assert.equal(res.status, 2, `${name}: ${res.stdout}${res.stderr}`);
    assert.equal(res.stdout, "", name);
    assert.match(res.stderr, /usage: node open-pr\.mjs/, name);
  }
  assert.deepEqual(gitCalls(w), []);
  assert.deepEqual(ghCalls(w), []);
});

// ---- guards -----------------------------------------------------------------------------

test("guard: the router modules spawn no gh and make no git push (ADR-017)", () => {
  const chainModules = fs.globSync("skills/*/scripts/*.mjs", { cwd: path.join(SCRIPTS, "../..") }).map((file) => `../../${file}`);
  assert.ok(chainModules.includes("../../skills/10x-orchestrate/scripts/chain.mjs"));
  for (const file of ["route.mjs", "chains.mjs", "state.mjs", "steps.mjs", "flow.mjs", "isolation.mjs", "git-operation.mjs", ...chainModules]) {
    const source = fs.readFileSync(path.join(SCRIPTS, file), "utf8");
    assert.equal(/["'`]gh["'`]/.test(source), false, `${file} must not call gh`);
    assert.equal(/["'`]push["'`]/.test(source), false, `${file} must not call git push`);
  }
});

test("guard: the script source names no merge, review, delete or force operation", () => {
  const source = fs.readFileSync(SCRIPT, "utf8");
  for (const word of ["\"merge\"", "\"review\"", "--force", "--delete", "--no-verify", "--set-upstream", "\"-u\"", "\"remove\"", "\"--amend\""]) {
    assert.equal(source.includes(word), false, word);
  }
});

test("configured publication preserves missing and empty legacy identity while requiring the exact generated branch", { skip }, () => {
  for (const empty of [false, true]) {
    const w = world({ prefix: "codex/" });
    if (empty) fs.writeFileSync(path.join(w.changeDir, "orchestrate/meta.json"), "{}");
    assert.equal(runScript(w).json.pushed, true);
    assert.equal(remoteRef(w), head(w));
  }
  const other = world({ prefix: "codex/", branch: "codex/demo-baseline" });
  assert.match(refuseWithoutWrites(other).reason, /HEAD is on codex\/demo-baseline, not codex\/demo/);
});

test("configured publication validates active prefixes, policy parsing and default branches before writes", { skip }, () => {
  const w = world({ prefix: "codex/", identity: true });
  for (const prefix of ["", " ", null, [], {}, 5, "-option/", "bad..ref/"]) {
    writePolicy(w, { isolation: { require: true, branchPrefix: prefix } });
    assert.match(refuseWithoutWrites(w).reason, /branchPrefix|Invalid run branch/);
    writePolicy(w, { isolation: { require: false, branchPrefix: prefix } });
    assert.match(refuseWithoutWrites(w).reason, /isolation.require/);
  }
  const policy = path.join(w.root, "context/foundation/orchestrate-policy.json");
  fs.writeFileSync(policy, "{");
  assert.match(refuseWithoutWrites(w).reason, /JSON|Unexpected|Expected/);
  writePolicy(w, { isolation: { require: true, branchPrefix: "codex/", defaultBranches: [w.branch] } });
  assert.match(refuseWithoutWrites(w).reason, /default branch/);
  writePolicy(w, { isolation: { require: true, branchPrefix: "codex/" } });
  g(w, w.wt, ["symbolic-ref", "refs/remotes/upstream/HEAD", "refs/remotes/upstream/codex/demo"]);
  assert.match(refuseWithoutWrites(w, ["demo", "--remote", "upstream"]).reason, /default branch of upstream/);
  fs.writeFileSync(path.join(w.bin, "git"), GIT_SHIM(REAL_GIT).replace("exec ", 'case "$*" in *refs/remotes/upstream/HEAD*) exit 70;; esac\nexec '));
  assert.match(refuseWithoutWrites(w, ["demo", "--remote", "upstream"]).reason, /Cannot read the default branch of upstream/);
});

test("configured base discovery excludes both run namespaces and keeps feature, tie and older-Git behavior", { skip }, () => {
  for (const oldGit of [false, true]) {
    const w = world({ prefix: "codex/", feature: true, identity: true });
    g(w, w.wt, ["push", "-q", "origin", "HEAD:refs/heads/codex/other-run", "HEAD:refs/heads/orchestrate/older-run"]);
    commitFile(w, w.wt, "later.txt", "later", "fix: later");
    if (oldGit) fs.writeFileSync(path.join(w.bin, "git"), GIT_SHIM(REAL_GIT).replace("exec ", 'case "$*" in *ahead-behind*) exit 128;; esac\nexec '));
    assert.equal(runScript(w).json.base, "feature/x");
  }
  const tie = world({ prefix: "codex/" });
  g(tie, tie.repo, ["push", "-q", "origin", "main:refs/heads/aaa-copy"]);
  assert.equal(runScript(tie).json.base, "main");
  assert.equal(runScript(tie, ["demo", "--base", "aaa-copy"]).json.base, "aaa-copy");
});

test("configured short prefix keeps the default base eligible and excludes nearer run refs", { skip }, () => {
  const w = world({ prefix: "ma", identity: true });
  g(w, w.repo, ["push", "-q", "origin", "main:refs/heads/aaa-copy"]);
  g(w, w.wt, ["push", "-q", "origin", "HEAD:refs/heads/maother", "HEAD:refs/heads/maretry.retry", "HEAD:refs/heads/orchestrate/older-run"]);
  commitFile(w, w.wt, "later.txt", "later", "fix: later");

  assert.equal(runScript(w).json.base, "main");
  assert.equal(ghCalls(w).find((a) => a[1] === "create")[7], "main");
  assert.equal(runScript(w, ["demo", "--base", "aaa-copy"]).json.base, "aaa-copy");
  assert.equal(ghCalls(w).filter((a) => a[1] === "create").at(-1)[7], "aaa-copy");
});

for (const base of ["release/1.x", "release"]) {
  test(`configured prefix permits the ordinary ancestor ${base} as a base`, { skip }, () => {
    const w = world({ prefix: "release", identity: true });
    g(w, w.wt, ["push", "-q", "origin", `HEAD:refs/heads/${base}`]);
    commitFile(w, w.wt, "later.txt", "later", "fix: later");

    assert.equal(runScript(w).json.base, base);
  });
}

test("configured default branches keep an overlapping ancestor eligible as a base without remote HEAD", { skip }, () => {
  const w = world({ prefix: "dev", identity: true });
  writePolicy(w, { isolation: { require: true, branchPrefix: "dev", defaultBranches: ["develop"] } });
  g(w, w.wt, ["push", "-q", "origin", "HEAD:refs/heads/develop"]);
  commitFile(w, w.wt, "later.txt", "later", "fix: later");

  const env = { GIT_FAIL_PROBE: "symbolic-ref -q refs/remotes/origin/HEAD" };
  assert.equal(runScript(w, undefined, { env }).json.base, "develop");
  assert.equal(ghCalls(w).some(([cmd, sub]) => cmd === "repo" && sub === "view"), false);
});

for (const source of ["remote HEAD", "GitHub"]) {
  test(`configured prefix permits a default base from ${source}`, { skip }, () => {
    const w = world({ prefix: "dev", identity: true });
    g(w, w.repo, ["push", "-q", "origin", "main:refs/heads/develop"]);
    g(w, w.wt, ["symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/develop"]);
    suppressAncestorEnumeration(w);
    const env = {};
    if (source === "GitHub") {
      env.GIT_FAIL_PROBE = "symbolic-ref -q refs/remotes/origin/HEAD";
      setAnswers(w, { "repo-view": { out: "develop" } });
    }

    assert.equal(runScript(w, undefined, { env }).json.base, "develop");
    assert.ok(gitCalls(w).some(([cmd]) => cmd === "for-each-ref"));
    assert.equal(ghCalls(w).some(([cmd, sub]) => cmd === "repo" && sub === "view"), source === "GitHub");
  });
}

test("configured automatic fallback bases validate names and exclude both run namespaces", { skip }, () => {
  for (const fallback of ["main", "codex/other-run", "orchestrate/older-run", "-option", "bad..ref"]) {
    const w = world({ prefix: "codex/" });
    g(w, w.wt, ["symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/codex/other-run"]);
    suppressAncestorEnumeration(w);
    setAnswers(w, { "repo-view": { out: fallback } });
    const result = runScript(w).json;
    assert.equal(result.pushed, fallback === "main", JSON.stringify(result));
    if (fallback === "main") assert.equal(result.base, "main");
    else assert.match(result.reason, /base branch not found/);
  }
  const remoteHead = world({ prefix: "codex/" });
  suppressAncestorEnumeration(remoteHead);
  assert.equal(runScript(remoteHead).json.base, "main");
  assert.equal(ghCalls(remoteHead).some((a) => a[0] === "repo"), false);
});

test("configured recovery commands preserve literal argv for Git-valid shell metacharacters", { skip }, () => {
  for (const prefix of ["codex/$(probe)/", "codex/;probe;/", "codex/'/"]) {
    for (const failure of ["missing-remote", "push", "pr"]) {
      const w = world({ prefix, identity: true, worktreeName: "wt $(probe);'" });
      const base = "feature/$(probe);'";
      g(w, w.repo, ["push", "-q", "origin", `main:refs/heads/${base}`]);
      g(w, w.repo, ["symbolic-ref", "refs/remotes/origin/HEAD", `refs/remotes/origin/${base}`]);
      let args = ["demo"];
      if (failure === "missing-remote") args.push("--remote", "upstream");
      if (failure === "push") {
        const stray = g(w, w.repo, ["commit-tree", g(w, w.repo, ["rev-parse", "HEAD^{tree}"]), "-p", "HEAD", "-m", "diverged"]);
        g(w, w.repo, ["push", "-q", "origin", `${stray}:refs/heads/${w.branch}`]);
      }
      if (failure === "pr") setAnswers(w, { "pr-create": { code: 1, err: "injected failure" } });
      const result = runScript(w, args).json;
      assert.ok(result.manual, JSON.stringify(result));
      const inert = tmpDir("as-opr-inert-");
      const calls = path.join(inert, "calls.log");
      const expanded = path.join(inert, "expanded");
      for (const command of ["git", "gh"]) fs.writeFileSync(path.join(inert, command),
        `#!/bin/sh\nprintf '%s\\037' '${command}' "$@" >> "$INERT_LOG"\nprintf '\\n' >> "$INERT_LOG"\n`, { mode: 0o755 });
      fs.writeFileSync(path.join(inert, "probe"), '#!/bin/sh\nprintf expanded >> "$EXPANDED"\n', { mode: 0o755 });
      const command = result.manual.split(", then")[0];
      const ran = spawnSync("/bin/sh", ["-c", command], {
        cwd: inert, encoding: "utf8", env: { ...envFor(w), PATH: inert, INERT_LOG: calls, EXPANDED: expanded },
      });
      assert.equal(ran.status, 0, ran.stderr);
      assert.equal(fs.existsSync(expanded), false, "no command substitution or extra command executes");
      const received = readLog(calls);
      const pr = ["gh", "pr", "create", "--repo", "acme/demo", "--head", w.branch, "--base", base, "--fill"];
      if (failure === "missing-remote") assert.deepEqual(received, [["git", "-C", w.wt, "remote", "add", "upstream", "<url>"]]);
      else if (failure === "push") assert.deepEqual(received, [["git", "-C", w.wt, "push", "origin", `refs/heads/${w.branch}:refs/heads/${w.branch}`], pr]);
      else assert.deepEqual(received, [pr]);
    }
  }
});
