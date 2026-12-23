// Real pre-init setup, both chains. Fixtures and all Git effects stay in scratch repositories.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { cleanupAll, run, git, gitEnv } from "../../../shared/test/helpers.mjs";
import {
  PREPARE_RUN, PROJECT_POLICY, relChange, fixture, fixtureRemote, setup, wrapper, commitProjectFiles,
  projectTools, launchSetup,
} from "../../../shared/test/prepare-run-helpers.mjs";
import { makeProject, planText, writeReview } from "./fixture.mjs";
import {
  success, linked, override, snapshot, setupRecord, dependencyManifest, dependencyIgnore, installed,
  hookPolicy, assertGateRetry, freshnessState, copyConflict, waitFor, cleanSuccess, initialize,
  originalState, blob, configurePrefix,
} from "../../../shared/test/prepare-run-cases.mjs";

after(cleanupAll);
const SCRIPTS = path.dirname(PREPARE_RUN);

test("opt-out without Git or a repository is read-only; bad argv never invokes Git", () => {
  const p = makeProject();
  p.chain = "10x";
  assert.equal(success(p, "opt-out").runRoot, p.root);
  const empty = path.join(p.base, "empty");
  fs.mkdirSync(empty);
  success(p, "opt-out", { env: { PATH: empty } });
  const w = wrapper(p);
  for (const args of [[], ["../bad"], ["demo", "--chain"], ["demo", "--chain", "bad"], ["demo", "--other"], ["demo", "extra"], ["demo", "--chain=10x"]]) {
    const res = run(p, args, { script: PREPARE_RUN, env: { ...gitEnv(p), ...w.env } });
    assert.equal(res.status, 2);
    assert.equal(res.stdout, "");
    assert.match(res.stderr, /Usage:/);
  }
  assert.equal(fs.existsSync(w.log), false);
});

function effectiveIsolation(p, scripts = SCRIPTS) {
  const code = `import {loadPolicy} from ${JSON.stringify(pathToFileURL(path.join(scripts, "state.mjs")).href)};
import {isolationOn} from ${JSON.stringify(pathToFileURL(path.join(scripts, "isolation.mjs")).href)};
console.log(JSON.stringify(isolationOn(loadPolicy())));`;
  const parity = spawnSync(process.execPath, ["--input-type=module", "-e", code], { cwd: p.root, env: gitEnv(p), encoding: "utf8", timeout: 120000 });
  assert.equal(parity.status, 0, parity.stderr);
  return JSON.parse(parity.stdout);
}

test("policy projection agrees with real loadPolicy/isolationOn for all supported JSON shapes", () => {
  const values = [{}, { isolation: {} }, { isolation: { require: true } }, { isolation: { require: false } },
    ...[null, "true", 1, [], false].map((isolation) => ({ isolation })),
    ...[null, "true", 1, [], {}].map((require) => ({ isolation: { require } }))];
  for (const value of values) {
    const p = fixture();
    override(p, value);
    success(p, effectiveIsolation(p) ? "created" : "opt-out");
  }
  const p = fixture();
  fs.unlinkSync(path.join(p.root, "context/foundation/agent-smith-policy.json"));
  success(p, "created");
});

test("policy projection follows changed shipped defaults and OpenSpec fragments", () => {
  const p = fixture();
  const plugin = path.join(p.base, "plugin");
  fs.cpSync(SCRIPTS, path.join(plugin, "shared/scripts"), { recursive: true });
  fs.cpSync(path.resolve(SCRIPTS, "../../skills"), path.join(plugin, "skills"), { recursive: true });
  const script = path.join(plugin, "shared/scripts/prepare-run.mjs");
  const base = path.join(plugin, "skills/10x-pipeline/policy.json");
  const fragment = path.join(plugin, "skills/openspec-pipeline/policy.json");
  fs.writeFileSync(base, JSON.stringify({ isolation: { require: false, branchPrefix: "base/" } }));
  fs.writeFileSync(fragment, JSON.stringify({ isolation: { require: true, branchPrefix: "fragment/" } }));
  override(p, { isolation: {} });
  assert.equal(effectiveIsolation(p, path.dirname(script)), true);
  assert.equal(success(p, "created", { script }).branch, "fragment/demo");
  fs.writeFileSync(fragment, JSON.stringify({ isolation: { require: false } }));
  assert.equal(effectiveIsolation(p, path.dirname(script)), false);
  success(p, "opt-out", { script });
});

test("invalid and unreadable policy fail before any mutation, even with privileged tests", () => {
  for (const text of ["{", "null", "[]", "true", "1", '"bad"', null]) {
    const p = fixture();
    const policy = path.join(p.root, "context/foundation/agent-smith-policy.json");
    if (text === null) { fs.unlinkSync(policy); fs.mkdirSync(policy); } else fs.writeFileSync(policy, text);
    const refs = git(p, ["show-ref"]);
    const exclude = fs.readFileSync(path.join(p.base, ".git/info/exclude"));
    const out = setup(p);
    assert.ok(out.reason);
    assert.equal(out.case, null);
    assert.equal(git(p, ["show-ref"]), refs);
    assert.deepEqual(fs.readFileSync(path.join(p.base, ".git/info/exclude")), exclude);
  }
});

test("excludes preserve bytes and newline boundaries; existing ignores add nothing", () => {
  const p = fixture();
  const file = path.join(p.base, ".git/info/exclude");
  fs.writeFileSync(file, "# existing bytes");
  success(p, "created");
  const bytes = fs.readFileSync(file, "utf8");
  assert.equal(bytes, "# existing bytes\n/.claude/worktrees/\n");
  success(p, "reused");
  assert.equal(fs.readFileSync(file, "utf8"), bytes);
  const q = fixture();
  fs.writeFileSync(path.join(q.base, ".git/info/exclude"), ".claude/\n");
  assert.equal(success(q, "created").excludeAdded, false);
});

test("status reports staged, unstaged, untracked and rename paths with repository-relative raw spelling", () => {
  const p = fixture("10x", "apps/widget");
  fs.renameSync(path.join(p.root, "tracked.txt"), path.join(p.root, "renamed é\n.txt"));
  git(p, ["add", "-u"]);
  fs.writeFileSync(path.join(p.root, "renamed é\n.txt"), "unstaged");
  fs.writeFileSync(path.join(p.root, "untracked space"), "untracked");
  const out = success(p, "created");
  assert.deepEqual(out.notInRun.sort(), ["apps/widget/tracked.txt", "apps/widget/renamed é\n.txt", "apps/widget/untracked space"].sort());
});

test("an untracked project prefix receives fresh change inputs; main branch registration is reused", () => {
  const p = fixture("10x", "apps/widget");
  const nested = path.join(p.base, "untracked/project");
  fs.mkdirSync(path.join(nested, "context/changes/demo"), { recursive: true });
  fs.writeFileSync(path.join(nested, "context/changes/demo/change.md"), "untracked project");
  const out = success({ ...p, root: nested }, "created");
  assert.equal(fs.readFileSync(path.join(out.runRoot, "context/changes/demo/change.md"), "utf8"), "untracked project");
  const q = fixture();
  git(q, ["branch", "-m", "agent-smith/demo"]);
  assert.equal(success(q, "reused").runRoot, q.root);
});

test("operational failures return honest JSON and leave created resources intact", () => {
  for (const match of ["show-ref", "worktree list", "check-ignore", "status", "worktree add"]) {
    const p = fixture();
    if (match === "worktree list") git(p, ["branch", "agent-smith/demo"]);
    const w = wrapper(p, "fail", match);
    assert.match(setup(p, { env: w.env }).reason, /injected Git failure/);
    assert.equal(fs.readdirSync(path.join(p.base, ".git")).some((name) => /\.(lock|pending|tmp)$/.test(name)), false);
  }
  const occupied = fixture();
  const target = path.join(occupied.root, ".claude/worktrees/agent-smith-demo");
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, "keep"), "valuable");
  assert.ok(setup(occupied).reason);
  assert.equal(fs.readFileSync(path.join(target, "keep"), "utf8"), "valuable");
  const exclude = fixture();
  fs.unlinkSync(path.join(exclude.base, ".git/info/exclude"));
  fs.mkdirSync(path.join(exclude.base, ".git/info/exclude"));
  assert.ok(setup(exclude).reason);
  const missing = fixture();
  fs.renameSync(missing.changeDir, `${missing.changeDir}-saved`);
  const failure = setup(missing);
  assert.equal(failure.case, "created");
  assert.equal(failure.copied, false);
  assert.ok(failure.reason);
  assert.equal(failure.worktree, null);
  assert.equal(failure.excludeAdded, false);
  assert.equal(git(missing, ["branch", "--list", "agent-smith/demo"]), "");
  fs.renameSync(`${missing.changeDir}-saved`, missing.changeDir);
  const resumed = success(missing, "created");
  assert.equal(fs.existsSync(path.join(resumed.runRoot, relChange("10x"), "change.md")), true);
});

function setupPreload(p, code) {
  const file = path.join(p.base, "setup-preload.mjs");
  fs.writeFileSync(file, `import fs from "node:fs";\n${code}\n`);
  return pathToFileURL(file).href;
}

function linkedOptOut() {
  const wt = linked(fixture());
  override(wt, { isolation: { require: false }, claudeCapture: { require: false } });
  return wt;
}

test("linked opt-out reads pending setup without creating or changing the branch lock", () => {
  const wt = linkedOptOut();
  const lock = setupRecord(wt, "lock");
  const common = path.dirname(lock);
  const before = fs.readdirSync(common).sort();
  const preload = setupPreload(wt, `
    const open = fs.openSync;
    fs.openSync = (file, flags, ...args) => {
      if (file === ${JSON.stringify(lock)} && flags !== "r") throw new Error("unexpected lock open");
      return open(file, flags, ...args);
    };
  `);
  success(wt, "opt-out", { env: { NODE_OPTIONS: `--import=${preload}` } });
  assert.deepEqual(fs.readdirSync(common).sort(), before);

  fs.writeFileSync(lock, "stale lock");
  const saved = snapshot(lock);
  success(wt, "opt-out");
  assert.deepEqual(snapshot(lock), saved);
});

for (const kind of ["malformed", "directory"]) {
  test(`linked opt-out refuses a ${kind} pending record with a stale lock`, () => {
    const wt = linkedOptOut();
    const file = setupRecord(wt);
    const lock = setupRecord(wt, "lock");
    fs.writeFileSync(lock, "leave stale lock");
    if (kind === "malformed") fs.writeFileSync(file, "{");
    else fs.mkdirSync(file);
    assert.match(setup(wt).reason, /Cannot read pending setup.*Inspect the record/);
    assert.equal(fs.readFileSync(lock, "utf8"), "leave stale lock");
    if (kind === "malformed") assert.equal(fs.readFileSync(file, "utf8"), "{");
    else assert.ok(fs.lstatSync(file).isDirectory());
  });
}

function linkedPendingRecord(wt) {
  const file = setupRecord(wt);
  fs.writeFileSync(file, JSON.stringify({
    root: wt.base, worktree: wt.top, prefix: "", chain: wt.chain, startCommit: git(wt, ["rev-parse", "HEAD"]),
  }));
  return file;
}

for (const [code, scenario] of [
  ["ENOENT", "disappearing"], ["EIO", "disappearing"], ["ENOENT", "retained"], ["ENOENT", "unverifiable"],
]) {
  test(`linked opt-out handles ${code} while reading pending setup (${scenario})`, () => {
    const wt = linkedOptOut();
    const file = linkedPendingRecord(wt);
    const before = snapshot(file);
    const preload = setupPreload(wt, `
      const file = ${JSON.stringify(file)};
      const code = ${JSON.stringify(code)};
      const scenario = ${JSON.stringify(scenario)};
      const open = fs.openSync;
      const lstat = fs.lstatSync;
      let attemptedOpen = false;
      fs.openSync = (name, ...args) => {
        if (name !== file) return open(name, ...args);
        attemptedOpen = true;
        if (scenario !== "retained") fs.unlinkSync(name);
        if (code === "ENOENT" && scenario !== "retained") return open(name, ...args);
        throw Object.assign(new Error("injected payload open error (" + code + ")"), { code });
      };
      fs.lstatSync = (name, ...args) => {
        if (name === file && attemptedOpen && scenario === "unverifiable") {
          throw Object.assign(new Error("injected confirmation error"), { code: "EIO" });
        }
        return lstat(name, ...args);
      };
    `);
    const options = { env: { NODE_OPTIONS: `--import=${preload}` } };
    if (code === "ENOENT" && scenario === "disappearing") {
      success(wt, "opt-out", options);
    } else {
      const out = setup(wt, options);
      assert.equal(out.runRoot, null);
      assert.match(out.reason, new RegExp(`Cannot read pending setup.*${code}.*Inspect the record`));
      assert.doesNotMatch(out.reason, /injected confirmation error/);
    }
    if (scenario === "retained") assert.deepEqual(snapshot(file), before);
    else assert.equal(fs.existsSync(file), false);
  });
}

for (const kind of ["symlink", "directory"]) {
  test(`linked opt-out refuses a pending record swapped for a ${kind} before opening`, () => {
    const wt = linkedOptOut();
    const file = linkedPendingRecord(wt);
    const saved = path.join(wt.root, "saved-pending.json");
    const contents = fs.readFileSync(file, "utf8");
    const preload = setupPreload(wt, `
      const open = fs.openSync;
      fs.openSync = (name, ...args) => {
        if (name === ${JSON.stringify(file)}) {
          fs.renameSync(name, ${JSON.stringify(saved)});
          if (${JSON.stringify(kind)} === "symlink") fs.symlinkSync(${JSON.stringify(saved)}, name);
          else fs.mkdirSync(name);
        }
        return open(name, ...args);
      };
    `);
    const out = setup(wt, { env: { NODE_OPTIONS: `--import=${preload}` } });
    assert.equal(out.runRoot, null);
    const detail = kind === "symlink" ? "ELOOP" : "expected a regular file";
    assert.match(out.reason, new RegExp(`Cannot read pending setup.*${detail}.*Inspect the record`));
    assert.equal(fs.readFileSync(saved, "utf8"), contents);
  });
}

for (const publication of [1, 2]) {
  test(`interrupted pending publication ${publication} leaves one staging file and retries cleanly`, () => {
    const p = fixture();
    const file = setupRecord(p);
    const temp = `${file}.tmp`;
    const lock = setupRecord(p, "lock");
    const preload = setupPreload(p, `
      const rename = fs.renameSync;
      let count = 0;
      fs.renameSync = (from, to) => {
        if (to === ${JSON.stringify(file)} && ++count === ${publication}) process.kill(process.pid, "SIGKILL");
        return rename(from, to);
      };
    `);
    const killed = spawnSync(process.execPath, ["--import", preload, PREPARE_RUN, "demo", "--chain", p.chain], {
      cwd: p.root, env: gitEnv(p), encoding: "utf8", timeout: 120000,
    });
    assert.ifError(killed.error);
    assert.equal(killed.signal, "SIGKILL", killed.stderr);
    const setupFiles = () => fs.readdirSync(path.dirname(file)).filter((name) => name.startsWith("agent-smith-setup-")).sort();
    const expected = [path.basename(lock), path.basename(temp)];
    const registrations = git(p, ["worktree", "list", "--porcelain"]);
    if (publication === 1) {
      assert.doesNotMatch(registrations, /branch refs\/heads\/agent-smith\/demo/);
      assert.equal(git(p, ["branch", "--list", "agent-smith/demo"]), "");
    } else {
      expected.push(path.basename(file));
      const pending = JSON.parse(fs.readFileSync(file, "utf8"));
      assert.equal(Object.hasOwn(pending, "copyComplete"), false);
      assert.ok(registrations.includes(`worktree ${pending.worktree}\n`), registrations);
      assert.match(registrations, /branch refs\/heads\/agent-smith\/demo/);
    }
    assert.deepEqual(setupFiles(), expected.sort());
    fs.unlinkSync(lock);
    success(p, publication === 1 ? "created" : "reused");
    assert.deepEqual(setupFiles(), []);
  });
}

test("pending publication replaces a stale staging symlink and preserves its target", () => {
  const p = fixture();
  const temp = setupRecord(p, "pending.tmp");
  const outside = path.join(p.root, "keep.txt");
  fs.writeFileSync(outside, "preserve outside bytes");
  fs.symlinkSync(outside, temp);
  success(p, "created");
  assert.equal(fs.lstatSync(temp, { throwIfNoEntry: false }), undefined);
  assert.equal(fs.readFileSync(outside, "utf8"), "preserve outside bytes");
});

test("pending publication preserves a directory at its staging path and the canonical record", () => {
  const p = fixture();
  const file = setupRecord(p);
  const temp = `${file}.tmp`;
  const record = JSON.stringify({
    root: p.root, worktree: path.join(p.root, ".claude/worktrees/agent-smith-demo"),
    prefix: "", chain: p.chain, startCommit: git(p, ["rev-parse", "HEAD"]),
  });
  fs.writeFileSync(file, record);
  fs.mkdirSync(temp);
  fs.writeFileSync(path.join(temp, "keep"), "preserve contents");
  const refused = setup(p);
  assert.equal(refused.runRoot, null);
  assert.ok(refused.reason.includes(temp), refused.reason);
  assert.equal(fs.readFileSync(path.join(temp, "keep"), "utf8"), "preserve contents");
  assert.equal(fs.readFileSync(file, "utf8"), record);
});

test("dependency-free and non-JS projects skip installation and still run committed readiness", () => {
  for (const manifest of [null, { name: "empty", dependencies: {} }]) {
    const p = fixture("10x", "apps/project");
    commitProjectFiles({ ...p, root: p.base }, {
      "package.json": dependencyManifest, ...(manifest ? {} : { "package-lock.json": "parent lock" }),
    });
    commitProjectFiles(p, { [PROJECT_POLICY]: hookPolicy("verify-ready"), ...(manifest ? { "package.json": manifest } : {}) });
    const tools = projectTools(p, { "verify-ready": "" });
    const out = success(p, "created", { env: tools.env });
    assert.deepEqual(tools.calls(), [{ name: "verify-ready", args: [], cwd: out.runRoot, stdin: "" }]);
  }
});

test("setup retries lockfile and manager failures without repeating the copy", () => {
  const p = fixture();
  commitProjectFiles(p, { "package.json": dependencyManifest, ".gitignore": dependencyIgnore });
  const tools = projectTools(p, {});
  const noLock = setup(p, { env: tools.env });
  assertGateRetry(p, noLock);
  assert.match(noLock.reason, /No supported lockfile.*package\.json.*package-lock\.json/);
  assert.equal(noLock.copied, true);
  const { worktree } = noLock;
  const edit = path.join(worktree, relChange(p.chain), "change.md");
  fs.writeFileSync(edit, "retained run edit");
  fs.writeFileSync(path.join(p.changeDir, "change.md"), "original checkout edit");
  fs.writeFileSync(path.join(worktree, "package-lock.json"), "locked");
  fs.writeFileSync(path.join(worktree, "yarn.lock"), "conflicting lock");
  const conflict = setup(p, { env: tools.env });
  assertGateRetry(p, conflict);
  assert.match(conflict.reason, /Conflicting package lockfiles.*package-lock\.json.*yarn\.lock/);
  fs.unlinkSync(path.join(worktree, "yarn.lock"));
  const manifest = path.join(worktree, "package.json");
  fs.writeFileSync(manifest, JSON.stringify({ ...dependencyManifest, packageManager: "yarn@1.0.0" }));
  const wrongManager = setup(p, { env: tools.env });
  assertGateRetry(p, wrongManager);
  assert.match(wrongManager.reason, /npm ci.*Set packageManager.*package\.json.*npm@/);
  assert.deepEqual(tools.calls(), []);
  fs.writeFileSync(manifest, JSON.stringify(dependencyManifest));
  const missing = setup(p, { env: tools.env });
  assertGateRetry(p, missing);
  assert.match(missing.reason, /npm ci.*executable not found on PATH/);
  tools.writeTool("npm", 'console.log("credential in stdout"); console.error("credential in stderr"); process.exit(17);');
  const failedInstall = setup(p, { env: tools.env });
  assertGateRetry(p, failedInstall);
  assert.match(failedInstall.reason, /npm ci.*exited with status 17/);
  assert.doesNotMatch(failedInstall.reason, /credential/);
  tools.writeTool("npm", installed);
  const retried = success(p, "reused", { env: tools.env });
  assert.equal(retried.runRoot, worktree);
  assert.equal(retried.copied, false);
  assert.equal(fs.readFileSync(edit, "utf8"), "retained run edit");
  assert.equal(fs.readFileSync(path.join(p.changeDir, "change.md"), "utf8"), "original checkout edit");
  assert.equal(fs.existsSync(setupRecord(p)), false);
  assert.deepEqual(cleanSuccess(p, retried).left, []);
  assert.equal(fs.readFileSync(path.join(p.changeDir, "change.md"), "utf8"), "original checkout edit");
});

test("setup protects tracked content behind an internal dependency root link", () => {
  const p = fixture();
  commitProjectFiles(p, { "package.json": dependencyManifest, "package-lock.json": "locked",
    "dependencies/keep": "tracked content", ".gitignore": dependencyIgnore, [PROJECT_POLICY]: hookPolicy("verify-ready") });
  const tools = projectTools(p, {});
  const failure = setup(p, { env: tools.env });
  assertGateRetry(p, failure);
  const dependencyLink = path.join(failure.worktree, "node_modules");
  fs.symlinkSync("dependencies", dependencyLink, "dir");
  tools.writeTool("npm", installed);
  const protectedLayout = setup(p, { env: tools.env });
  assertGateRetry(p, protectedLayout);
  assert.match(protectedLayout.reason, /npm ci.*tracked dependency content.*dependencies[/\\]keep/);
  assert.deepEqual(tools.calls(), []);
  assert.equal(fs.readFileSync(path.join(failure.worktree, "dependencies/keep"), "utf8"), "tracked content");
  fs.unlinkSync(dependencyLink);
  tools.writeTool("verify-ready", "");
  success(p, "reused", { env: tools.env });
});

test("setup validates manifest and lockfile links before invoking a package manager", () => {
  const p = fixture();
  commitProjectFiles(p, { "package-lock.json": "locked", "outside.json": dependencyManifest });
  const originalManifest = path.join(p.root, "outside.json");
  fs.symlinkSync(originalManifest, path.join(p.root, "package.json"));
  git(p, ["add", "--", "package.json"]);
  git(p, ["commit", "-qm", "fixture manifest link"]);
  const tools = projectTools(p, { npm: "" });
  const manifestFailure = setup(p, { env: tools.env });
  assertGateRetry(p, manifestFailure);
  assert.match(manifestFailure.reason, /regular package manifest.*package\.json/);
  const root = manifestFailure.worktree;
  fs.unlinkSync(path.join(root, "package.json"));
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify(dependencyManifest));
  const lock = path.join(root, "package-lock.json");
  fs.unlinkSync(lock);
  fs.symlinkSync(path.join(p.root, "package-lock.json"), lock);
  const lockFailure = setup(p, { env: tools.env });
  assertGateRetry(p, lockFailure);
  assert.match(lockFailure.reason, /npm ci.*regular lockfile.*package-lock\.json/);
  assert.deepEqual(tools.calls(), []);
  fs.unlinkSync(lock);
  fs.writeFileSync(lock, "locked");
  success(p, "reused", { env: tools.env });
});

test("readiness must be valid and comes from the retained worktree's committed policy on retry", () => {
  const p = fixture();
  commitProjectFiles(p, {
    "package.json": dependencyManifest, "package-lock.json": "locked",
    [PROJECT_POLICY]: hookPolicy(" "), ".gitignore": dependencyIgnore,
  });
  const tools = projectTools(p, {
    npm: installed,
    "bad-ready": 'console.log("credential in stdout"); console.error("credential in stderr"); process.exit(26);',
    "good-ready": 'if (!fs.existsSync("node_modules/ready")) process.exit(27);',
  });
  const invalid = setup(p, { env: tools.env });
  assertGateRetry(p, invalid);
  assert.match(invalid.reason, /Set readiness to a non-blank command.*HEAD:context\/foundation/);
  assert.deepEqual(tools.calls(), []);
  const run = { ...p, root: invalid.worktree };
  override(run, hookPolicy("good-ready"));
  assert.match(setup(p, { env: tools.env }).reason, /Set readiness to a non-blank command/);
  assert.deepEqual(tools.calls(), []);
  commitProjectFiles(run, { [PROJECT_POLICY]: hookPolicy("bad-ready") });
  const failedHook = setup(p, { env: tools.env });
  assertGateRetry(p, failedHook);
  assert.match(failedHook.reason, /Readiness command "bad-ready".*exited with status 26/);
  assert.doesNotMatch(failedHook.reason, /credential/);
  const retryEdit = path.join(run.root, relChange(p.chain), "change.md");
  fs.writeFileSync(retryEdit, "preserve between gate retries");
  commitProjectFiles(run, { [PROJECT_POLICY]: hookPolicy("good-ready") });
  const out = success(p, "reused", { env: tools.env });
  assert.equal(out.copied, false);
  assert.equal(out.runRoot, run.root);
  assert.equal(fs.readFileSync(retryEdit, "utf8"), "preserve between gate retries");
  assert.deepEqual(tools.calls().map(({ name }) => name), ["npm", "bad-ready", "npm", "good-ready"]);
});

test("setup rejects a committed readiness policy link before manager execution", () => {
  const p = fixture();
  commitProjectFiles(p, { "package.json": dependencyManifest, "package-lock.json": "locked",
    "outside-policy.json": hookPolicy("verify-ready") });
  const policy = path.join(p.root, PROJECT_POLICY);
  fs.unlinkSync(policy);
  fs.symlinkSync(path.join(p.root, "outside-policy.json"), policy);
  git(p, ["add", "--", PROJECT_POLICY]);
  git(p, ["commit", "-qm", "fixture policy link"]);
  const tools = projectTools(p, { npm: "", "verify-ready": "" });
  const failed = setup(p, { env: tools.env });
  assertGateRetry(p, failed);
  assert.match(failed.reason, /regular committed policy file.*HEAD:/);
  assert.deepEqual(tools.calls(), []);
  fs.unlinkSync(path.join(failed.worktree, PROJECT_POLICY));
  commitProjectFiles({ ...p, root: failed.worktree }, { [PROJECT_POLICY]: hookPolicy("verify-ready") });
  success(p, "reused", { env: tools.env });
});

test("copy-complete recovery refuses a pinned start outside worktree HEAD ancestry", () => {
  const p = fixture();
  commitProjectFiles(p, { [PROJECT_POLICY]: hookPolicy("verify-ready") });
  const tools = projectTools(p, { "verify-ready": "process.exit(1);" });
  assertGateRetry(p, setup(p, { env: tools.env }));
  const pendingFile = setupRecord(p);
  const pending = JSON.parse(fs.readFileSync(pendingFile, "utf8"));
  const original = pending.startCommit;
  pending.startCommit = git(p, ["commit-tree", "HEAD^{tree}", "-m", "disjoint fixture start"]);
  assert.notEqual(pending.startCommit, original);
  fs.writeFileSync(pendingFile, JSON.stringify(pending));
  const refused = setup(p, { env: tools.env });
  assert.match(refused.reason, /expected.*ancestor of HEAD.*preserve worktree edits/);
  assert.equal(refused.runRoot, null);
  assert.equal(tools.calls().length, 1);
  pending.startCommit = original;
  fs.writeFileSync(pendingFile, JSON.stringify(pending));
  tools.writeTool("verify-ready", "");
  success(p, "reused", { env: tools.env });
});

test("fresh setup chooses origin or the sole remote and keeps equal and ahead starts pinned", () => {
  for (const [remoteName, ahead] of [["origin", false], ["upstream", true]]) {
    const p = fixture();
    const remote = fixtureRemote(p, remoteName);
    const integrationTip = git(p, ["rev-parse", "HEAD"]);
    if (ahead) git(p, ["commit", "--allow-empty", "-qm", "local-only commit"]);
    else git(p, ["remote", "add", "extra", `${remote.dir}-unreachable`]);
    const expected = git(p, ["rev-parse", "HEAD"]);
    const w = wrapper(p);
    const out = success(p, "created", { env: w.env });
    assert.deepEqual(out.base, { remote: remoteName, branch: "release", behind: 0 });
    assert.equal(git(p, ["-C", out.runRoot, "rev-parse", "HEAD"]), expected);
    const calls = fs.readFileSync(w.log, "utf8").trim().split("\n").map(JSON.parse);
    assert.deepEqual(calls.find(([cmd]) => cmd === "ls-remote"), ["ls-remote", "--symref", "--", remoteName, "HEAD"]);
    const fetch = calls.find(([cmd]) => cmd === "fetch");
    for (const arg of ["--no-tags", "--no-recurse-submodules", "--refmap=", "--no-write-fetch-head"]) assert.ok(fetch.includes(arg), arg);
    assert.deepEqual(fetch.slice(-3), ["--", remoteName, integrationTip]);
    assert.deepEqual(calls.find(([cmd]) => cmd === "rev-list"), ["rev-list", "--left-right", "--count", `${expected}...${integrationTip}`]);
  }
});

test("integrationBranch selects an exact named remote ref and validates active overrides", () => {
  const p = fixture();
  const remote = fixtureRemote(p);
  remote.git(["branch", "team/integration", "HEAD"]);
  remote.advance("named integration change", "team/integration");
  const w = wrapper(p);
  override(p, { isolation: { integrationBranch: "team/integration" } });
  const lagging = setup(p, { env: w.env });
  assert.deepEqual(lagging.base, { remote: "origin", branch: "team/integration", behind: 1 });
  assert.match(lagging.reason, /1 commit behind origin\/team\/integration/);
  const calls = fs.readFileSync(w.log, "utf8").trim().split("\n").map(JSON.parse);
  assert.deepEqual(calls.find(([cmd]) => cmd === "ls-remote"), ["ls-remote", "--refs", "--", "origin", "refs/heads/team/integration"]);

  override(p, { isolation: { integrationBranch: "missing" } });
  assert.match(setup(p).reason, /Remote origin did not advertise a valid commit for integration branch missing/);
  for (const integrationBranch of ["", "  ", 7, ["main"], "release/*", "a..b"]) {
    override(p, { isolation: { integrationBranch } });
    assert.match(setup(p).reason, /isolation\.integrationBranch/);
  }
  assert.equal(fs.existsSync(setupRecord(p)), false);
  override(p, { isolation: { require: false, integrationBranch: 7 } });
  assert.equal(success(p, "opt-out").base, undefined);
});

test("freshness discovery and transport failures keep the original checkout retryable", () => {
  const p = fixture();
  const remote = fixtureRemote(p);
  const fetchHead = path.join(p.base, ".git/FETCH_HEAD");
  fs.writeFileSync(fetchHead, "preserve existing FETCH_HEAD\n");
  for (const [stage, reason] of [["ls-remote", /Read integration branch HEAD from origin/],
    ["fetch", /Fetch integration branch release from origin/], ["rev-list", /Compare original HEAD with origin\/release/]]) {
    const before = freshnessState(p);
    const out = setup(p, { env: wrapper(p, "fail", stage).env });
    assert.match(out.reason, reason);
    assert.match(out.reason, /Git exited 70/);
    assert.doesNotMatch(out.reason, /injected Git failure/);
    assert.equal(out.base, undefined);
    assert.deepEqual(freshnessState(p), before);
  }
  remote.git(["symbolic-ref", "HEAD", "refs/heads/unborn"]);
  assert.match(setup(p).reason, /Remote origin did not advertise a default branch/);
  remote.git(["symbolic-ref", "HEAD", "refs/heads/release"]);
  git(p, ["remote", "set-url", "origin", `${remote.dir}-unreachable`]);
  assert.match(setup(p).reason, /Read integration branch HEAD from origin: Git exited/);
  git(p, ["remote", "set-url", "origin", remote.dir]);
  git(p, ["remote", "rename", "origin", "upstream"]);
  git(p, ["remote", "add", "other", remote.dir]);
  assert.match(setup(p).reason, /several remotes.*none is origin/);
  git(p, ["remote", "rename", "upstream", "origin"]);
  success(p, "created");
});

test("fresh setup refuses shallow history without creating a run", () => {
  const p = fixture();
  fixtureRemote(p);
  git(p, ["fetch", "--depth=1", "origin", "refs/heads/release"]);
  const before = freshnessState(p);
  assert.match(setup(p).reason, /shallow repository.*Unshallow the original checkout/);
  assert.deepEqual(freshnessState(p), before);
});

test("freshness runs only before a new registration, including an unregistered pending retry", () => {
  const local = fixture();
  assert.deepEqual(success(local, "created").base, { skipped: "no-remote" });

  const p = fixture();
  const remote = fixtureRemote(p);
  const file = setupRecord(p);
  const startCommit = git(p, ["rev-parse", "HEAD"]);
  const worktree = path.join(p.root, ".claude/worktrees/agent-smith-demo");
  const pending = JSON.stringify({ root: p.root, worktree, prefix: "", chain: p.chain, startCommit });
  fs.writeFileSync(file, pending);
  const tip = remote.advance("new upstream commit");
  assert.equal(setup(p).base.behind, 1);
  assert.equal(fs.readFileSync(file, "utf8"), pending);
  git(p, ["merge", "--ff-only", tip]);
  const saved = success(p, "created");
  assert.equal(saved.base.behind, 0);
  initialize(p, saved);
  assert.equal(fs.existsSync(file), false);
  remote.advance("a later upstream commit");
  const w = wrapper(p, "fail", "ls-remote");
  assert.equal(success(p, "reused", { env: w.env }).base, undefined);
  assert.equal(success({ ...p, root: saved.runRoot }, "in-run-worktree", { env: w.env }).base, undefined);
  assert.deepEqual(cleanSuccess(p, saved, { env: w.env }).base, saved.base);
  override(p, { isolation: { require: false }, claudeCapture: { require: false } });
  assert.equal(success(p, "opt-out", { env: w.env }).base, undefined);
  assert.ok(!fs.readFileSync(w.log, "utf8").trim().split("\n").map(JSON.parse)
    .some(([cmd]) => ["remote", "ls-remote", "fetch"].includes(cmd)));

  const retry = fixture("10x", null, true);
  const retryRemote = fixtureRemote(retry);
  const conflict = copyConflict(retry);
  retryRemote.advance("after registration");
  conflict.fix();
  const recovered = success(retry, "reused", { env: wrapper(retry, "fail", "ls-remote").env });
  assert.equal(recovered.runRoot, conflict.out.worktree);
  assert.equal(recovered.base, undefined);
});

test("unavailable registered worktrees cannot select a replacement repository", () => {
  const p = fixture("10x", null, true);
  const wt = linked(p);
  fs.renameSync(wt.top, `${wt.top}-moved`);
  const unavailable = setup(p);
  assert.ok(unavailable.reason.includes(wt.top), unavailable.reason);
  assert.match(unavailable.reason, /git worktree prune --dry-run/);
  fs.mkdirSync(wt.top);
  git(p, ["-C", wt.top, "init", "-q"]);
  assert.match(setup(p).reason, /no longer belongs/);
});

test("pending setup refuses to copy into a same-branch replacement repository", () => {
  const p = fixture("10x", null, true);
  const failure = copyConflict(p);
  failure.fix();
  const top = failure.out.worktree;
  fs.renameSync(top, `${top}-moved`);
  assert.match(setup(p).reason, /git worktree prune --dry-run/);
  fs.mkdirSync(top);
  git(p, ["-C", top, "init", "-q"]);
  git(p, ["-C", top, "symbolic-ref", "HEAD", "refs/heads/agent-smith/demo"]);
  const keep = path.join(top, "keep.txt");
  fs.writeFileSync(keep, "replacement worktree contents");
  assert.match(setup(p).reason, /no longer belongs/);
  assert.equal(fs.readFileSync(keep, "utf8"), "replacement worktree contents");
  assert.equal(fs.existsSync(path.join(top, relChange(p.chain))), false);
  assert.ok(fs.existsSync(setupRecord(p)));
});

test("pending setup refuses source changes, ambiguous router state and a changed worktree commit", () => {
  const p = fixture("10x", null, true);
  const failure = copyConflict(p);
  failure.fix();
  const destination = path.join(failure.out.worktree, relChange(p.chain));
  const keep = path.join(destination, "change.md");
  fs.writeFileSync(keep, "preserve destination");
  const before = snapshot(keep);
  const pending = setupRecord(p);
  const intent = fs.readFileSync(pending, "utf8");
  fs.renameSync(p.changeDir, `${p.changeDir}-saved`);
  assert.match(setup(p).reason, /Change folder is missing/);
  fs.renameSync(`${p.changeDir}-saved`, p.changeDir);
  const sourceState = path.join(p.changeDir, "agent-smith");
  fs.mkdirSync(sourceState);
  fs.symlinkSync("missing-log", path.join(sourceState, "run.jsonl"));
  assert.match(setup(p).reason, /source now contains router state/);
  fs.unlinkSync(path.join(sourceState, "run.jsonl"));

  const state = path.join(destination, "agent-smith");
  fs.mkdirSync(state);
  const meta = path.join(state, "meta.json");
  const log = path.join(state, "run.jsonl");
  fs.writeFileSync(meta, "{}");
  assert.match(setup(p).reason, /router state without a saved run identity/);
  assert.equal(fs.readFileSync(meta, "utf8"), "{}");
  fs.writeFileSync(meta, "{");
  assert.match(setup(p).reason, /Cannot read saved run identity/);
  assert.equal(fs.readFileSync(meta, "utf8"), "{");
  fs.unlinkSync(meta);
  fs.symlinkSync("missing-meta", meta);
  assert.match(setup(p).reason, /ambiguous router state/);
  assert.equal(fs.readlinkSync(meta), "missing-meta");
  fs.unlinkSync(meta);
  fs.writeFileSync(log, "existing log");
  assert.match(setup(p).reason, /ambiguous router state/);
  assert.equal(fs.readFileSync(log, "utf8"), "existing log");
  fs.unlinkSync(log);
  git(p, ["-C", failure.out.worktree, "commit", "--allow-empty", "-qm", "advanced worktree"]);
  assert.match(setup(p).reason, /expected commit.*found/);
  assert.deepEqual(snapshot(keep), before);
  assert.equal(fs.readFileSync(pending, "utf8"), intent);
});

test("pending setup without registration requires a fresh branch and readable intent", () => {
  for (const topology of ["fresh", "unregistered", "other registration"]) {
    const p = fixture();
    const worktree = path.join(p.root, ".claude/worktrees/agent-smith-demo");
    const file = setupRecord(p);
    fs.writeFileSync(file, "{");
    assert.match(setup(p).reason, /Cannot read pending setup.*Inspect/);
    assert.equal(fs.readFileSync(file, "utf8"), "{");
    const record = JSON.stringify({ root: p.root, worktree, prefix: "", chain: p.chain, startCommit: git(p, ["rev-parse", "HEAD"]) });
    fs.writeFileSync(file, record);
    if (topology === "unregistered") {
      git(p, ["branch", "agent-smith/demo"]);
      assert.match(setup(p).reason, /no registered worktree.*Inspect git worktree list/);
      assert.equal(fs.existsSync(worktree), false);
      assert.equal(fs.readFileSync(file, "utf8"), record);
    } else if (topology === "other registration") {
      git(p, ["worktree", "add", "-qb", "other-branch", worktree]);
      assert.match(setup(p).reason, /registered to another branch or detached/);
      assert.equal(fs.readFileSync(file, "utf8"), record);
    } else {
      assert.equal(success(p, "created").copied, true);
      assert.equal(fs.existsSync(file), false);
    }
  }
});

test("an incomplete worktree with a committed opt-out points back to the original project", () => {
  const p = fixture("10x", null, true);
  override(p, { isolation: { require: false }, claudeCapture: { require: false } });
  git(p, ["add", "context/foundation/agent-smith-policy.json"]);
  git(p, ["commit", "-qm", "opt-out policy"]);
  override(p, { isolation: { require: true } });
  const failure = copyConflict(p);
  const file = setupRecord(p);
  const before = snapshot(file);
  const lock = setupRecord(p, "lock");
  fs.writeFileSync(lock, "leave stale lock");
  const out = setup({ ...p, root: failure.out.worktree });
  assert.match(out.reason, /original project root/);
  assert.ok(out.reason.includes(p.root), out.reason);
  assert.deepEqual(snapshot(file), before);
  assert.equal(fs.readFileSync(lock, "utf8"), "leave stale lock");
});

test("Git discovery preserves the source index when clean file timestamps changed", () => {
  const p = fixture();
  const index = path.join(p.base, ".git/index");
  const before = fs.readFileSync(index);
  fs.utimesSync(path.join(p.root, "tracked.txt"), 1200000000, 1200000000);
  success(p, "created");
  assert.deepEqual(fs.readFileSync(index), before);
});

test("command allowlist and automatic tracking config remain unchanged", () => {
  const p = fixture();
  git(p, ["config", "branch.autoSetupMerge", "always"]);
  const config = fs.readFileSync(path.join(p.base, ".git/config"));
  const w = wrapper(p);
  success(p, "created", { env: w.env });
  success(p, "reused", { env: w.env });
  assert.deepEqual(fs.readFileSync(path.join(p.base, ".git/config")), config);
  const calls = fs.readFileSync(w.log, "utf8").trim().split("\n").map(JSON.parse);
  assert.ok(calls.some((args) => args.includes("--no-track")));
  assert.ok(calls.every((args) => !args.some((arg) => /^(?:push|config|commit|reset|clean|remove|prune|delete|--force|--no-verify)$/.test(arg))));
  const source = fs.readFileSync(PREPARE_RUN, "utf8");
  assert.doesNotMatch(source, /from ["'].\/(?:state|route|isolation|steps|flow|preplan)\.mjs/);
  assert.doesNotMatch(source, /\b(?:execSync|execFileSync|runGh)\b|spawn\(["'](?:gh|sh|bash|cp)["']/);
  assert.doesNotMatch(source, /["'](?:push|config|commit|reset|clean|--force|--no-verify)["']/);
});

test("interruption after registration can recover a previously untracked nested prefix", async () => {
  const p = fixture();
  const root = path.join(p.base, "untracked/project");
  const changeDir = path.join(root, relChange(p.chain));
  fs.mkdirSync(changeDir, { recursive: true });
  fs.writeFileSync(path.join(changeDir, "change.md"), "untracked project inputs");
  const caller = { ...p, root, changeDir };
  const w = wrapper(p, "pause");
  const first = launchSetup(caller, w.env);
  const stopped = first.done.then(() => false, () => true);
  try {
    await waitFor(w.signal);
    const top = path.join(root, ".claude/worktrees/agent-smith-demo");
    const runRoot = path.join(top, "untracked/project");
    assert.equal(fs.existsSync(runRoot), false);
    assert.equal(JSON.parse(fs.readFileSync(setupRecord(p), "utf8")).worktree, top);
    assert.ok(first.child.kill("SIGKILL"));
    fs.writeFileSync(w.release, "continue");
    assert.equal(await stopped, true);
    const lock = setupRecord(p, "lock");
    assert.equal(fs.readFileSync(lock, "utf8"), `${first.child.pid}\n`);
    assert.match(setup(caller).reason, /Setup lock exists.*inspect/);
    fs.unlinkSync(lock);
    assert.match(setup({ ...p, root: top }).reason, /original project root/);

    const recovered = success(caller, "reused");
    assert.equal(recovered.runRoot, runRoot);
    assert.equal(recovered.copied, true);
    assert.equal(fs.readFileSync(path.join(runRoot, relChange(p.chain), "change.md"), "utf8"), "untracked project inputs");
    assert.equal(fs.existsSync(setupRecord(p)), false);
  } finally {
    fs.writeFileSync(w.release, "continue");
    await stopped;
  }
});

test("fresh copy replaces destination symlinks without writing through them", () => {
  const p = fixture("10x", null, true);
  const outside = path.join(p.base, "outside");
  fs.writeFileSync(outside, "keep outside");
  const link = path.join(p.changeDir, "link");
  fs.symlinkSync(outside, link);
  git(p, ["add", "--", path.relative(p.base, link)]);
  git(p, ["commit", "-qm", "committed link"]);
  const out = success(p, "created");
  assert.equal(fs.readlinkSync(path.join(out.runRoot, relChange("10x"), "link")), outside);
  assert.equal(fs.readFileSync(outside, "utf8"), "keep outside");
  const q = fixture("10x", null, true);
  const qLink = path.join(q.changeDir, "link");
  fs.symlinkSync(outside, qLink);
  git(q, ["add", "--", path.relative(q.base, qLink)]);
  git(q, ["commit", "-qm", "committed link"]);
  fs.unlinkSync(qLink);
  fs.writeFileSync(qLink, "fresh file");
  const replaced = success(q, "created");
  assert.equal(fs.lstatSync(path.join(replaced.runRoot, relChange("10x"), "link")).isSymbolicLink(), false);
  assert.equal(fs.readFileSync(outside, "utf8"), "keep outside");
  const r = fixture("10x", null, true);
  const file = path.join(r.changeDir, "change.md");
  fs.unlinkSync(file);
  fs.symlinkSync(outside, file);
  const changed = success(r, "created");
  assert.equal(fs.readlinkSync(path.join(changed.runRoot, relChange("10x"), "change.md")), outside);
  assert.equal(fs.readFileSync(outside, "utf8"), "keep outside");
});

test("a preexisting setup lock is preserved for inspection", () => {
  const p = fixture();
  const lock = path.join(p.base, ".git/agent-smith-setup-agent-smith%2Fdemo.lock");
  fs.writeFileSync(lock, "inspect me");
  assert.match(setup(p).reason, /Setup lock exists/);
  assert.equal(fs.readFileSync(lock, "utf8"), "inspect me");
});

for (const archive of [false, true]) {
  test(`10x: cleanup follows immediate ${archive ? "archive" : "done"} initialization`, () => {
    const p = fixture();
    fs.writeFileSync(path.join(p.changeDir, "change.md"), "---\nchange_id: demo\nstatus: planned\ncreated: 2026-11-14\n---\n");
    fs.writeFileSync(path.join(p.changeDir, "plan.md"), planText({ done: 1 }));
    writeReview(p, "plan-review", { verdict: "SOUND" });
    writeReview(p, "impl-review", { verdict: "APPROVED" });
    const time = Date.now() / 1000;
    fs.utimesSync(path.join(p.changeDir, "reviews/plan-review.md"), time + 2, time + 2);
    fs.utimesSync(path.join(p.changeDir, "reviews/impl-review.md"), time + 4, time + 4);
    const { saved, res, meta } = initialize(p, undefined, archive ? ["--archive"] : []);
    assert.equal(res.json.action, archive ? "archive" : "done", res.stdout);
    assert.deepEqual(cleanSuccess(p, saved).left, []);
    assert.equal(fs.existsSync(p.changeDir), false);
    assert.ok(blob(p, meta, "plan.md").includes(Buffer.from("- [x]")));
  });
}

test("active prefixes reject invalid values and default collisions before mutation; opt-out bypasses prefix validation", () => {
  for (const prefix of ["", " ", null, 7, {}, [], "-option/", "bad..ref/", "bad ref/", "refs@{/", "/absolute/"]) {
    const p = fixture();
    configurePrefix(p, prefix);
    const state = originalState(p);
    const exclude = snapshot(path.join(p.base, ".git/info/exclude"));
    assert.match(setup(p).reason, /branchPrefix|Invalid run branch/);
    assert.deepEqual(originalState(p), state);
    assert.deepEqual(snapshot(path.join(p.base, ".git/info/exclude")), exclude);
    override(p, { isolation: { require: false, branchPrefix: prefix } });
    success(p, "opt-out");
  }
  for (const remote of [false, true]) {
    const p = fixture();
    configurePrefix(p, "codex/", remote ? {} : { defaultBranches: ["codex/demo"] });
    if (remote) {
      git(p, ["update-ref", "refs/remotes/origin/codex/demo", "HEAD"]);
      git(p, ["symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/codex/demo"]);
    }
    const state = originalState(p);
    assert.match(setup(p).reason, /default branch/);
    assert.deepEqual(originalState(p), state);
  }
});
