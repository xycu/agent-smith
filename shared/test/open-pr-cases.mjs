import { chainFixture } from "./chains.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { cleanEnv } from "./helpers.mjs";

export const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../scripts/open-pr.mjs");
export const win = process.platform === "win32";
export const REAL_GIT = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
export const skip = (win || !REAL_GIT) && "needs /bin/sh and git";
export const dirs = [];

export function tmpDir(prefix) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix));
  dirs.push(dir);
  return dir;
}

export const GIT_SHIM = (real) => `#!/bin/sh
if [ -n "$EXPECTED_RUN_LOCK" ] && [ ! -s "$EXPECTED_RUN_LOCK" ]; then exit 91; fi
printf '%s\\037' "$@" >> "$GIT_LOG"
printf '\\n' >> "$GIT_LOG"
if [ "$*" = "$GIT_FAIL_PROBE" ]; then exit 1; fi
if [ "$OPEN_PR_FAIL_ADD_AFTER_STAGING" = "1" ] && [ "$*" = "add -A" ]; then
  "${real}" "$@" || exit $?
  echo 'injected add failure' >&2
  exit 1
fi
if [ -n "$GIT_PROBE_ROOT" ] && [ "$*" = "rev-parse --path-format=absolute --git-path MERGE_HEAD" ]; then
  printf '%s/metadata-\\377/MERGE_HEAD\\n' "$GIT_PROBE_ROOT"
  exit 0
fi
exec "${real}" "$@"
`;

// Kinds: pr-list, pr-create, repo-view. Files <FAKE_GH_DIR>/<kind>.{out,err,code}. The --body-file is copied to body-<n>.txt.
export const GH_SHIM = `#!/bin/sh
if [ -n "$EXPECTED_RUN_LOCK" ] && [ ! -s "$EXPECTED_RUN_LOCK" ]; then exit 91; fi
D="$FAKE_GH_DIR"
n=$(( $(cat "$D/count" 2>/dev/null || echo 0) + 1 ))
echo "$n" > "$D/count"
printf '%s\\037' "$@" >> "$D/calls.log"
printf '\\n' >> "$D/calls.log"
prev=
for a in "$@"; do
  if [ "$prev" = --body-file ]; then cp "$a" "$D/body-$n.txt"; fi
  prev="$a"
done
kind="$1-$2"
if [ -f "$D/$kind.err" ]; then cat "$D/$kind.err" >&2; fi
if [ -f "$D/$kind.out" ]; then cat "$D/$kind.out"; fi
code=0
if [ -f "$D/$kind.code" ]; then code=$(cat "$D/$kind.code"); fi
exit "$code"
`;

export const GH_URL = "https://github.com/acme/demo.git";
export const PR_URL = "https://github.com/acme/demo/pull/7";
export const REPORT = "# Run report: demo\n\nGoal: ship it for @alice\nOutcome: done\n\n| # | Step |\n| --- | --- |\n| 1 | plan |\n\nSteps: 1\n";
export const CHANGE_MD = "---\nchange_id: demo\ntitle: Demo title\nstatus: implementing\n---\n\n## Notes\n";

export function envFor(w) {
  return {
    ...cleanEnv(),
    HOME: w.base,
    GIT_CONFIG_GLOBAL: os.devNull,
    GIT_CONFIG_SYSTEM: os.devNull,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CEILING_DIRECTORIES: path.dirname(w.base),
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.com",
    GIT_CONFIG_COUNT: "2",
    GIT_CONFIG_KEY_0: "commit.gpgsign",
    GIT_CONFIG_VALUE_0: "false",
    GIT_CONFIG_KEY_1: "init.defaultBranch",
    GIT_CONFIG_VALUE_1: "main",
  };
}

// Setup git: the real binary, not the shim, so the logs hold only the script's calls.
export function g(w, cwd, args) {
  const res = spawnSync(REAL_GIT, args, { cwd, encoding: "utf8", env: envFor(w) });
  if (res.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${res.stderr}`);
  return res.stdout.trim();
}

export function commitFile(w, cwd, file, text, message) {
  fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
  fs.writeFileSync(path.join(cwd, file), text);
  g(w, cwd, ["add", "--", file]);
  g(w, cwd, ["commit", "-q", "-m", message]);
}

// A repository with main pushed to the bare remote, origin/HEAD -> main, and a linked worktree on orchestrate/demo
// branched from `from`. With start: true the worktree has the start commit of a run.
export function world({ id = "demo", url = GH_URL, from = "main", feature = false, start = true, chain = "10x", withGh = true,
  prefix = "orchestrate/", branch = `${prefix}${id}`, nest = null, identity = false, worktreeName = "wt", advanceBeforeFork = false } = {}) {
  const base = tmpDir("as-opr-");
  const w = { base, id, chain, branch, repo: path.join(base, "repo"), bare: path.join(base, "remote.git"), wt: path.join(base, worktreeName) };
  w.root = nest ? path.join(w.wt, nest) : w.wt;
  fs.mkdirSync(w.repo);
  g(w, base, ["init", "-q", "--bare", w.bare]);
  g(w, w.repo, ["init", "-q"]);
  commitFile(w, w.repo, "README.md", "hello\n", "chore: init");
  if (advanceBeforeFork) commitFile(w, w.repo, "before-fork.txt", "before fork\n", "feat: advance main before fork");
  g(w, w.repo, ["remote", "add", "origin", url]);
  g(w, w.repo, ["config", "remote.origin.pushurl", w.bare]);
  g(w, w.repo, ["push", "-q", "origin", "main"]);
  g(w, w.repo, ["symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main"]);
  if (feature) {
    g(w, w.repo, ["checkout", "-q", "-b", "feature/x"]);
    commitFile(w, w.repo, "feature.txt", "f1\n", "feat: one");
    commitFile(w, w.repo, "feature.txt", "f2\n", "feat: two");
    g(w, w.repo, ["push", "-q", "origin", "feature/x"]);
    g(w, w.repo, ["checkout", "-q", "main"]);
    from = "feature/x";
  }
  g(w, w.repo, ["worktree", "add", "-q", "-b", branch, w.wt, from]);
  const changeDir = path.join(w.root, chainFixture(chain).liveRoot, id);
  w.changeDir = changeDir;
  fs.mkdirSync(path.join(changeDir, "orchestrate"), { recursive: true });
  if (chain === "10x") fs.writeFileSync(path.join(changeDir, "change.md"), CHANGE_MD);
  fs.writeFileSync(path.join(changeDir, "orchestrate", "report.md"), REPORT.replace("# Run report: demo", `# Run report: ${id}`));
  if (prefix !== "orchestrate/") writePolicy(w, { isolation: { require: true, branchPrefix: prefix } });
  if (identity) fs.writeFileSync(path.join(changeDir, "orchestrate/meta.json"), JSON.stringify({ id, isolated: true, branch, ...(chain === "openspec" ? { chain } : {}) }));
  if (start) {
    g(w, w.wt, ["add", "-A"]);
    g(w, w.wt, ["commit", "-q", "-m", `chore(${id}): start run`]);
  }
  w.bin = tmpDir("as-opr-bin-");
  w.fake = tmpDir("as-opr-fake-");
  w.gitLog = path.join(w.fake, "git.log");
  fs.writeFileSync(path.join(w.bin, "git"), GIT_SHIM(REAL_GIT), { mode: 0o755 });
  if (withGh) fs.writeFileSync(path.join(w.bin, "gh"), GH_SHIM, { mode: 0o755 });
  setAnswers(w, { "pr-list": { out: "[]" }, "pr-create": { out: `${PR_URL}\n` } });
  return w;
}

export function writePolicy(w, policy) {
  const file = path.join(w.root, "context/foundation/agent-smith-policy.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(policy));
}

export function setAnswers(w, answers) {
  for (const [kind, a] of Object.entries(answers)) {
    for (const ext of ["out", "err", "code"]) fs.rmSync(path.join(w.fake, `${kind}.${ext}`), { force: true });
    for (const [ext, value] of Object.entries(a)) fs.writeFileSync(path.join(w.fake, `${kind}.${ext}`), String(value));
  }
}

export function runScript(w, args = [w.id], { cwd = w.root, onlyBin = false, env = {} } = {}) {
  const res = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd,
    encoding: "utf8",
    env: {
      ...envFor(w),
      PATH: onlyBin ? w.bin : `${w.bin}${path.delimiter}${process.env.PATH}`,
      GIT_LOG: w.gitLog,
      FAKE_GH_DIR: w.fake,
      ...env,
    },
  });
  let json = null;
  try { json = JSON.parse(res.stdout); } catch { /* leave null */ }
  if (res.status === 0) assert.equal(res.stdout.trim().split("\n").length, 1, `one JSON line: ${res.stdout}`);
  assertNoForbidden(w);
  return { status: res.status, json, stdout: res.stdout, stderr: res.stderr };
}

export const readLog = (file) => fs.existsSync(file)
  ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => l.split("\u001f").slice(0, -1))
  : [];
export const gitCalls = (w) => readLog(w.gitLog);
export const ghCalls = (w) => readLog(path.join(w.fake, "calls.log"));

export const FORBIDDEN = ["--force", "-f", "--force-with-lease", "-u", "--set-upstream", "--no-verify", "--amend", "rebase", "merge", "review", "--delete", "-d", "-D"];

export function assertNoForbidden(w) {
  for (const args of [...gitCalls(w), ...ghCalls(w)]) {
    for (const a of args) {
      assert.ok(!FORBIDDEN.includes(a) && !a.startsWith("--force"), `forbidden argument ${a} in ${args.join(" ")}`);
    }
    assert.ok(!(args[0] === "worktree" && args[1] === "remove"), args.join(" "));
    assert.ok(!(args[0] === "config"), `git config call: ${args.join(" ")}`);
  }
}

export const WRITES = new Set(["add", "commit", "push", "reset", "update-ref", "branch", "tag", "checkout", "switch", "stash", "config"]);

export const remoteRef = (w, branch = w.branch) => {
  const res = spawnSync(REAL_GIT, ["--git-dir", w.bare, "rev-parse", "-q", "--verify", `refs/heads/${branch}`], { encoding: "utf8", env: envFor(w) });
  return res.status === 0 ? res.stdout.trim() : null;
};
export const head = (w) => g(w, w.wt, ["rev-parse", "HEAD"]);

export function capturedBody(w) {
  const files = fs.readdirSync(w.fake).filter((f) => /^body-\d+\.txt$/.test(f));
  assert.equal(files.length, 1, `expected one captured body, got ${files}`);
  return fs.readFileSync(path.join(w.fake, files[0]), "utf8");
}

// ---- configured and recorded branch identity ---------------------------------------------

export function publicationSnapshot(w) {
  const index = g(w, w.wt, ["rev-parse", "--path-format=absolute", "--git-path", "index"]);
  const read = (file) => fs.existsSync(file) ? fs.readFileSync(file) : null;
  return { head: head(w), index: read(index), kept: read(path.join(w.root, "kept.txt")),
    meta: read(path.join(w.changeDir, "orchestrate/meta.json")),
    policy: read(path.join(w.root, "context/foundation/agent-smith-policy.json")) };
}

export function refuseWithoutWrites(w, args = [w.id, "--chain", w.chain]) {
  const before = publicationSnapshot(w);
  const gitStart = gitCalls(w).length;
  const ghStart = ghCalls(w).length;
  const result = runScript(w, args);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.json.pushed, false, result.stdout);
  assert.ok(result.json.reason, result.stdout);
  assert.deepEqual(publicationSnapshot(w), before);
  assert.deepEqual(gitCalls(w).slice(gitStart).filter((a) => WRITES.has(a[0])), []);
  assert.deepEqual(ghCalls(w).slice(ghStart), []);
  return result.json;
}
