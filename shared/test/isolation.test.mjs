// Run isolation gate (worktree-step-commits, Phase 2): init requires a linked worktree on a run branch, stores
// meta.isolated and meta.branch at the first init, and next puts the working-directory rules before every prompt.
// Real linked worktrees in scratch repositories, hermetic git.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  cleanupAll, run, git, gitAvailable, gitEnv, gitInit, writeResult, writeLog, writeMetaFile, readLogEntries,
  readMetaFile, entry,
} from "./helpers.mjs";
import { chainFixture } from "./chains.mjs";

const { makeProject } = chainFixture("10x");

after(cleanupAll);

const SKILL_DIR = path.resolve(import.meta.dirname, "../../skills/10x-pipeline");
const POLICY = JSON.parse(fs.readFileSync(path.join(SKILL_DIR, "policy.json"), "utf8"));
const RULES = fs.readFileSync(path.join(SKILL_DIR, "prompts/worktree.md"), "utf8").trim();
const GOAL = "Add a retry counter to the status output so the report shows how often each step ran again";
const ON = { isolation: { require: true } };
const OVERRIDE_NAMED = /\{ "isolation": \{ "require": false \} \}/;
const skip = !gitAvailable() && "git is not available";

// A scratch repository whose main checkout holds the committed project (change folder and override).
function repo({ policy = ON, nest = null } = {}) {
  const project = makeProject({ policy, nest });
  gitInit(project);
  git(project, ["add", "-A"]);
  git(project, ["commit", "-q", "-m", "chore: project"]);
  project.git = true;
  return project;
}

// A linked worktree of `main` under .claude/worktrees/, on a new branch, as the orchestrator makes it.
// The returned project object points at the run root inside the worktree.
function worktree(main, branch = `agent-smith/${main.id}`, name = `agent-smith-${main.id}`) {
  const top = path.join(main.base, ".claude/worktrees", name);
  git(main, ["worktree", "add", "-q", "-b", branch, top]);
  const prefix = path.relative(main.base, main.root);
  const root = prefix ? path.join(top, prefix) : top;
  const changeDir = path.join(root, "context/changes", main.id);
  return {
    id: main.id, base: main.base, top, root, changeDir, git: true,
    agentDir: path.join(changeDir, "agent-smith"), planFile: path.join(changeDir, "plan.md"),
  };
}

const initIn = (project, extra = []) => run(project, ["init", project.id, "--goal", GOAL, ...extra], { env: gitEnv(project) });
const nextIn = (project) => run(project, ["next", project.id], { env: gitEnv(project) });

function assertHalt(res, pattern, project) {
  assert.equal(res.status, 1, res.stdout + res.stderr);
  assert.equal(res.json.action, "halt", res.stdout);
  assert.match(res.json.reason, pattern);
  assert.match(res.json.reason, /Nothing was written\.$/);
  if (project) assert.equal(fs.existsSync(project.agentDir), false, "nothing was written");
}

test("2.1 policy.json ships the isolation block on, and the worktree prompt wired", () => {
  assert.deepEqual(POLICY.isolation, {
    require: true,
    defaultBranches: ["main", "master"],
    branchPrefix: "agent-smith/",
    integrationBranch: null,
    gitTimeoutMs: 120000,
    commit: { message: "chore({id}): step {n} {step}", startMessage: "chore({id}): start run" },
    rollback: { ref: "refs/agent-smith/{id}/{run}/failed-{n}" },
  });
  assert.equal(POLICY.prompts.worktree, "@prompts/worktree.md");
  assert.ok(RULES.includes("{workdir}"));
  assert.doesNotMatch(RULES, /\b(sonnet|opus|haiku|fable|effort|tier|model)\b/i);
  // A Codex child read the old blanket rule as a ban on reading installed skills outside the worktree.
  assert.match(RULES, /installed skill, plugin or tool file lies outside `\{workdir\}`.*\*\*MAY\*\* read it where it lies/);
  assert.match(RULES, /a file lies outside `\{workdir\}`.*\*\*WHEN\*\* you would change it \*\*THEN\*\* you \*\*MUST NOT\*\* change it/);
  assert.doesNotMatch(RULES, /\*\*WHEN\*\* you read, create, edit or delete a file \*\*THEN\*\*/);
});

test("2.1 the main checkout halts, names the override and writes nothing", { skip }, () => {
  const main = repo();
  const res = initIn(main);
  assertHalt(res, /main checkout/, main);
  assert.match(res.json.reason, OVERRIDE_NAMED);
});

test("2.1 a project root below the repository top level halts in the main checkout too", { skip }, () => {
  const main = repo({ nest: "app" });
  assertHalt(initIn(main), /main checkout/, main);
});

test("2.1 a directory that is not a git work tree halts and names the override", { skip }, () => {
  const project = makeProject({ policy: ON });
  project.git = true;
  const res = initIn(project);
  assertHalt(res, /needs a git work tree/, project);
  assert.match(res.json.reason, OVERRIDE_NAMED);
});

test("2.1 a linked worktree on agent-smith/<id> passes and stores meta.isolated and meta.branch", { skip }, () => {
  const main = repo();
  const wt = worktree(main);
  const res = initIn(wt);
  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.equal(res.json.action, "run");
  assert.equal(res.json.step, "plan");
  const meta = readMetaFile(wt);
  assert.equal(meta.isolated, true);
  assert.equal(meta.branch, "agent-smith/demo");
  // init calls next in the same process, so the first prompt already carries the rules, with the run root.
  const rules = RULES.replaceAll("{workdir}", wt.root);
  assert.ok(res.json.prompt.startsWith(rules + "\n\n"), res.json.prompt.slice(0, 200));
  assert.ok(res.json.prompt.includes("Run /10x-plan demo"));
  // The main checkout is untouched.
  assert.equal(fs.existsSync(main.agentDir), false);
});

test("2.1 a project root below the repository top level passes in its worktree", { skip }, () => {
  const main = repo({ nest: "app" });
  const wt = worktree(main);
  assert.ok(wt.root.endsWith(path.join("agent-smith-demo", "app")));
  const res = initIn(wt);
  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.equal(readMetaFile(wt).isolated, true);
  assert.ok(res.json.prompt.includes(`\`${wt.root}\``));
});

test("2.1 a detached HEAD halts", { skip }, () => {
  const main = repo();
  const wt = worktree(main);
  git(main, ["-C", wt.top, "checkout", "-q", "--detach"]);
  assertHalt(initIn(wt), /HEAD is detached/, wt);
});

test("2.1 a default branch from the policy list halts", { skip }, () => {
  const main = repo();
  const wt = worktree(main, "master", "wt-master");
  assertHalt(initIn(wt), /Branch master is a default branch/, wt);
});

test("2.1 the branch origin/HEAD points to counts as a default branch, without its remote name", { skip }, () => {
  const main = repo();
  git(main, ["update-ref", "refs/remotes/origin/trunk", "HEAD"]);
  git(main, ["symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/trunk"]);
  const wt = worktree(main, "trunk", "wt-trunk");
  assertHalt(initIn(wt), /Branch trunk is a default branch/, wt);
});

test("2.1 a linked worktree on a branch without the agent-smith/ prefix halts", { skip }, () => {
  const main = repo();
  const wt = worktree(main, "feature/x", "wt-feature");
  assertHalt(initIn(wt), /does not start with agent-smith\//, wt);
});

test("2.1 git ignoring a router file halts", { skip }, () => {
  const main = repo();
  const wt = worktree(main);
  fs.writeFileSync(path.join(wt.top, ".gitignore"), "*.jsonl\n");
  assertHalt(initIn(wt), /git ignores context\/changes\/demo\/agent-smith\/run\.jsonl/, wt);
});

test("2.1 a resume of a log with executed entries and no meta.isolated halts, names the override and writes nothing", { skip }, () => {
  const main = repo();
  const wt = worktree(main);
  writeLog(wt, [entry(1, "plan", { template: "plan" })]);
  writeMetaFile(wt, { id: "demo", goal: GOAL });
  const before = fs.readFileSync(path.join(wt.agentDir, "meta.json"), "utf8");
  const res = initIn(wt);
  assertHalt(res, /not started isolated/);
  assert.match(res.json.reason, OVERRIDE_NAMED);
  assert.equal(fs.readFileSync(path.join(wt.agentDir, "meta.json"), "utf8"), before);
  assert.equal(readLogEntries(wt).length, 1);
});

test("2.1 a resume keeps meta.isolated, and a resume on another branch halts", { skip }, () => {
  const main = repo();
  const wt = worktree(main);
  assert.equal(initIn(wt).status, 0);
  writeResult(wt, { status: "failed", note: "x" });
  const again = initIn(wt);
  assert.equal(again.status, 0, again.stdout);
  assert.equal(readMetaFile(wt).isolated, true);
  assert.equal(readMetaFile(wt).branch, "agent-smith/demo");
  git(main, ["-C", wt.top, "checkout", "-q", "-b", "agent-smith/other"]);
  const before = fs.readFileSync(path.join(wt.agentDir, "meta.json"), "utf8");
  assertHalt(initIn(wt), /started on branch agent-smith\/demo and HEAD is on agent-smith\/other/);
  assert.equal(fs.readFileSync(path.join(wt.agentDir, "meta.json"), "utf8"), before);
});

test("2.1 require false keeps today's behaviour: no meta.isolated, no worktree rules, also in the main checkout", { skip }, () => {
  const main = repo({ policy: {} });
  const res = initIn(main);
  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.equal(res.json.step, "plan");
  const meta = readMetaFile(main);
  assert.equal(Object.hasOwn(meta, "isolated"), false);
  assert.equal(Object.hasOwn(meta, "branch"), false);
  assert.ok(res.json.prompt.startsWith("Run /10x-plan demo"));
  assert.equal(res.json.prompt.includes("Working directory rules"), false);
  // A value other than the boolean true is off too.
  const loose = repo({ policy: { isolation: { require: "true" } } });
  const res2 = initIn(loose);
  assert.equal(res2.status, 0, res2.stdout);
  assert.equal(Object.hasOwn(readMetaFile(loose), "isolated"), false);
});

test("2.2 next puts the worktree rules before every prompt of an isolated run only", { skip }, () => {
  const main = repo();
  const wt = worktree(main);
  assert.equal(initIn(wt).status, 0);
  writeResult(wt, { status: "failed", note: "no plan" });
  const retry = nextIn(wt);
  assert.equal(retry.json.action, "run", retry.stdout);
  assert.ok(retry.json.prompt.startsWith(RULES.replaceAll("{workdir}", wt.root) + "\n\n"));
  assert.equal(retry.json.prompt.split("Working directory rules").length - 1, 1, "the rules appear once");

  const plain = repo({ policy: {} });
  assert.equal(initIn(plain).status, 0);
  writeResult(plain, { status: "failed", note: "no plan" });
  const plainRetry = nextIn(plain);
  assert.equal(plainRetry.json.action, "run");
  assert.equal(plainRetry.json.prompt.includes("Working directory rules"), false);
});

test("next halts and writes nothing when isolation is required and init never ran", { skip }, () => {
  const main = repo();
  const branch = git(main, ["branch", "--show-current"]);
  const res = nextIn(main);
  assertHalt(res, /isolation\.require/, main);
  assert.match(res.json.reason, /run init first/i);
  assert.equal(git(main, ["branch", "--show-current"]), branch);
  assert.equal(git(main, ["status", "--porcelain"]), "");
});

test("next halts and leaves meta.json and run.jsonl byte-identical when meta.json lacks isolated", { skip }, () => {
  const main = repo();
  const wt = worktree(main);
  writeMetaFile(wt, { id: wt.id, goal: GOAL });
  writeLog(wt, [entry(1, "score", { result: { status: "done", note: "ok" } })]);
  const read = (f) => fs.readFileSync(path.join(wt.agentDir, f), "utf8");
  const before = [read("meta.json"), read("run.jsonl")];
  assertHalt(nextIn(wt), /run init first/i);
  assert.deepEqual([read("meta.json"), read("run.jsonl")], before);
});

test("next advances a run that init recorded as isolated", { skip }, () => {
  const main = repo();
  const wt = worktree(main);
  assert.equal(initIn(wt).status, 0);
  writeResult(wt, { status: "failed", note: "no plan" });
  const res = nextIn(wt);
  assert.equal(res.json.action, "run", res.stdout);
  assert.ok(readLogEntries(wt).length >= 2);
  assert.equal(readMetaFile(wt).isolated, true);
});

test("next without meta.json keeps today's behavior when isolation is off", { skip }, () => {
  const main = repo({ policy: {} });
  const res = nextIn(main);
  assert.equal(res.json.action, "run", res.stdout);
  assert.equal(Object.hasOwn(readMetaFile(main), "isolated"), false);
});

test("2.1 init without change.md halts and makes no start commit (missing change.md)", { skip }, () => {
  const main = makeProject({ policy: ON, change: false });
  gitInit(main);
  git(main, ["add", "-A"]);
  git(main, ["commit", "-q", "-m", "chore: project"]);
  main.git = true;
  const wt = worktree(main);
  const before = git(wt, ["rev-parse", "HEAD"]);
  const res = initIn(wt);
  assert.equal(res.status, 1, res.stdout + res.stderr);
  assert.match(res.json.reason, /No change folder\. Run \/10x-new demo first\./);
  assert.equal(fs.existsSync(wt.agentDir), false);
  assert.equal(git(wt, ["rev-parse", "HEAD"]), before);
});

for (const prefix of ["codex/", "runs-"]) {
  test(`configured isolation accepts literal ${prefix} and keeps saved identity with zero or executed entries`, { skip }, () => {
    for (const executed of [false, true]) {
      const main = repo({ policy: { isolation: { require: true, branchPrefix: prefix } }, nest: "apps/widget" });
      const branch = `${prefix}demo-baseline`;
      const wt = worktree(main, branch);
      if (executed) assert.equal(initIn(wt).json.action, "run");
      else writeMetaFile(wt, { id: "demo", isolated: true, branch, goal: GOAL });
      const policy = path.join(wt.root, "context/foundation/agent-smith-policy.json");
      const original = fs.readFileSync(policy, "utf8");
      const before = fs.readFileSync(path.join(wt.agentDir, "meta.json"));
      const head = git(wt, ["-C", wt.root, "rev-parse", "HEAD"]);
      for (const changedPrefix of ["changed/", null, "", "bad..ref/"]) {
        fs.writeFileSync(policy, JSON.stringify({ isolation: { require: true, branchPrefix: changedPrefix } }));
        const refused = initIn(wt);
        assertHalt(refused, /isolation.branchPrefix.*recorded branch/);
        assert.ok(refused.json.reason.includes(branch), refused.stdout);
        assert.match(refused.json.reason, /restore.*resume/i);
        assert.deepEqual(fs.readFileSync(path.join(wt.agentDir, "meta.json")), before);
        assert.equal(git(wt, ["-C", wt.root, "rev-parse", "HEAD"]), head);
      }
      fs.writeFileSync(policy, original);
      const result = initIn(wt);
      if (!executed) assert.equal(result.json.action, "run", result.stdout);
      assert.equal(readMetaFile(wt).branch, branch);
    }
  });
}

test("configured isolation rejects invalid prefixes before state writes and retains explicit opt-out", { skip }, () => {
  for (const prefix of [null, "", " ", [], {}, 1, "-option/", "bad..ref/", "@{-1}"]) {
    const main = repo({ policy: { isolation: { require: true, branchPrefix: prefix } } });
    const wt = worktree(main, "codex/demo");
    assertHalt(initIn(wt), /branchPrefix|Invalid run branch/, wt);
    const policy = path.join(wt.root, "context/foundation/agent-smith-policy.json");
    fs.writeFileSync(policy, JSON.stringify({ isolation: { require: false, branchPrefix: prefix }, claudeCapture: { require: false }, score: { minRigor: null } }));
    assert.equal(initIn(wt).json.action, "run");
  }
});

test("configured isolation protects main checkout, detached HEAD, defaults and wrong saved branch", { skip }, () => {
  const main = repo({ policy: { isolation: { require: true, branchPrefix: "codex/", defaultBranches: ["codex/default"] } } });
  assertHalt(initIn(main), /main checkout/, main);
  const defaults = worktree(main, "codex/default", "default");
  assertHalt(initIn(defaults), /default branch/, defaults);
  const wt = worktree(main, "codex/demo");
  git(main, ["-C", wt.root, "checkout", "-q", "--detach"]);
  assertHalt(initIn(wt), /HEAD is detached/, wt);
  git(main, ["-C", wt.root, "checkout", "-q", "codex/demo"]);
  writeMetaFile(wt, { id: "demo", isolated: true, branch: "codex/demo-other" });
  const before = fs.readFileSync(path.join(wt.agentDir, "meta.json"));
  assertHalt(initIn(wt), /started on branch codex\/demo-other/);
  assert.deepEqual(fs.readFileSync(path.join(wt.agentDir, "meta.json")), before);
});

test("init refuses another change's run branch and names both ids", { skip }, () => {
  const main = repo();
  for (const branch of ["agent-smith/other", "agent-smith/demo-baselines", "agent-smith/demo-baseline-2", "agent-smith/demo-extra"]) {
    const wt = worktree(main, branch, branch.replace("/", "-"));
    const owner = branch.slice("agent-smith/".length);
    assertHalt(initIn(wt), new RegExp(`belongs to change ${owner}, not to change demo`), wt);
    assert.equal(fs.existsSync(path.join(wt.root, "context/changes/demo/agent-smith")), false);
  }
});

test("init accepts the baseline branch of the change", { skip }, () => {
  const main = repo();
  const wt = worktree(main, "agent-smith/demo-baseline");
  assert.equal(initIn(wt).json.action, "run");
});

test("a saved identity on another change's branch halts with the other-change message only", { skip }, () => {
  const main = repo();
  const wt = worktree(main, "agent-smith/other");
  writeMetaFile(wt, { id: "demo", isolated: true, branch: "agent-smith/other" });
  const res = initIn(wt);
  assertHalt(res, /belongs to change other, not to change demo/);
  assert.doesNotMatch(res.json.reason, /Restore isolation\.branchPrefix/);
});
