// Churn risk through the CLI: hermetic scratch git repos, asserted via `risk` and `next`.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  cleanupAll, chainRunner, dryRunRepo, writeLog, readMetaFile, writeMetaFile, gitAvailable, gitEnv,
  gitInit, commitFiles, git,
} from "./helpers.mjs";
import { chains } from "./chains.mjs";

after(cleanupAll);

const skip = gitAvailable() ? false : "git is not installed";
const OLD = "2020-01-01T12:00:00Z";

for (const fixture of chains) {
  const { id: chain, makeProject, init } = fixture;
  const run = chainRunner(fixture);

  function risk(project) {
    const res = run(project, ["risk", project.id], { env: gitEnv(project) });
    assert.equal(res.status, 0, res.stderr || res.stdout);
    return res.json;
  }

  function runWithGit(project, args) {
    return run(project, args, { env: gitEnv(project) });
  }

  function planWith(...lines) {
    return fixture.planText?.({ files: lines });
  }

  test(`${chain}: a repo with 10 or more recent commits reports source window`, { skip }, () => {
    const project = makeProject({ plan: planWith("**File**: `x.js`") });
    dryRunRepo(project);
    assert.equal(risk(project).source, "window");
  });

  test(`${chain}: counts [1,1,1,1,4,9] give threshold 4 and two hot paths`, { skip }, () => {
    const project = makeProject({ plan: planWith("**File**: `x.js`") });
    dryRunRepo(project);
    assert.deepEqual(risk(project).hot, ["f4.js", "f9.js"]);
  });

  test(`${chain}: hotMinCommits blocks a young repo`, { skip }, () => {
    const project = makeProject({ plan: planWith("**File**: `a.js`") });
    gitInit(project);
    commitFiles(project, ["a.js", "b.js"], { message: "c1" });
    commitFiles(project, ["a.js"], { message: "c2" });
    for (let i = 3; i <= 10; i++) commitFiles(project, [`only${i}.js`], { message: `c${i}` });
    const r = risk(project);
    assert.equal(r.source, "window");
    assert.deepEqual(r.hot, []);
  });

  test(`${chain}: excluded globs never count`, { skip }, () => {
    const project = makeProject({ plan: planWith("**File**: `docs/guide.md`") });
    gitInit(project);
    for (let i = 1; i <= 10; i++) {
      commitFiles(project, ["context/notes.txt", "docs/guide.md", "README.md", "package-lock.json", "src/x.md", "app.js"], { message: `c${i}` });
    }
    const r = risk(project);
    assert.equal(r.source, "window");
    assert.deepEqual(r.hot, ["app.js"]);
  });

  test(`${chain}: fewer than minCommitsInWindow in the window falls back to all history`, { skip }, () => {
    const project = makeProject({ plan: planWith("**File**: `x.js`") });
    gitInit(project);
    for (let i = 1; i <= 12; i++) commitFiles(project, ["old.js"], { date: OLD, message: `c${i}` });
    const r = risk(project);
    assert.equal(r.source, "all-history");
    assert.deepEqual(r.hot, ["old.js"]);
  });

  test(`${chain}: still fewer commits gives no hot paths and unavailable`, { skip }, () => {
    const project = makeProject({ plan: planWith("**File**: `a.js`") });
    gitInit(project);
    for (let i = 1; i <= 5; i++) commitFiles(project, ["a.js"], { message: `c${i}` });
    const r = risk(project);
    assert.equal(r.source, "unavailable");
    assert.deepEqual(r.hot, []);
    assert.equal(r.level, null);
  });

  test(`${chain}: a mistyped risk.churn.since gives unavailable`, { skip }, () => {
    const project = makeProject({ plan: planWith("**File**: `f9.js`"), policy: { risk: { churn: { since: "bogus" } } } });
    dryRunRepo(project);
    const r = risk(project);
    assert.equal(r.source, "unavailable");
    assert.deepEqual(r.hot, []);
  });

  test(`${chain}: an unreachable baseSha gives unavailable`, { skip }, () => {
    const project = makeProject({ plan: planWith("**File**: `f9.js`") });
    dryRunRepo(project);
    init(project, "fix typo");
    const meta = readMetaFile(project);
    meta.baseSha = "0123456789abcdef0123456789abcdef01234567";
    writeMetaFile(project, meta);
    assert.equal(risk(project).source, "unavailable");
  });

  test(`${chain}: a baseSha that looks like an option is rejected`, { skip }, () => {
    const project = makeProject({ plan: planWith("**File**: `f9.js`") });
    dryRunRepo(project);
    writeMetaFile(project, { chain, id: "demo", goal: "x", baseSha: "--output=evil" });
    assert.equal(risk(project).source, "unavailable");
  });

  test(`${chain}: init stores baseSha once; later commits do not change the hot set`, { skip }, () => {
    const project = makeProject({ plan: planWith("**File**: `late.js`") });
    dryRunRepo(project);
    const head = git(project, ["rev-parse", "HEAD"]);
    assert.equal(runWithGit(project, ["init", project.id, "--goal", "fix typo"]).status, 0);
    assert.equal(readMetaFile(project).baseSha, head);
    writeLog(project, []);
    for (let i = 0; i < 6; i++) commitFiles(project, ["late.js"], { message: `late${i}` });
    runWithGit(project, ["init", project.id]);
    assert.equal(readMetaFile(project).baseSha, head);
    const r = risk(project);
    assert.deepEqual(r.hot, ["f4.js", "f9.js"]);
    assert.deepEqual(r.planHits, []);
  });

  test(`${chain}: a directory that is not a git repo gives unavailable, no flag, no exception`, { skip }, () => {
    const project = makeProject({ plan: planWith("**File**: `f9.js`") });
    const r = risk(project);
    assert.equal(r.source, "unavailable");
    assert.deepEqual(r.hot, []);
    assert.equal(r.level, null);
    const res = runWithGit(project, ["init", project.id, "--goal", "fix typo"]);
    assert.equal(res.status, 0);
    assert.equal(readMetaFile(project).baseSha, undefined);
    assert.equal(readMetaFile(project).rigor.level, "lean");
  });

  test(`${chain}: an exclude override that is not an array is ignored without a stack trace`, { skip }, () => {
    const project = makeProject({ plan: planWith("**File**: `f9.js`"), policy: { risk: { churn: { exclude: "context/**" } } } });
    dryRunRepo(project);
    const res = runWithGit(project, ["risk", project.id]);
    assert.equal(res.status, 0);
    assert.equal(res.stderr, "");
    assert.equal(res.json.source, "window");
    // The shipped list still applies, so README.md stays out.
    assert.deepEqual(res.json.hot, ["f4.js", "f9.js"]);
  });

  test(`${chain}: risk writes nothing`, { skip }, () => {
    const project = makeProject({ plan: planWith("**File**: `f9.js`") });
    dryRunRepo(project);
    risk(project);
    assert.equal(fs.existsSync(project.agentDir), false);
    assert.equal(risk(project).source, "window");
  });
}
