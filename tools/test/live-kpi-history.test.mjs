import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { removeTree } from "../../skills/10x-pipeline/scripts/remove-tree.mjs";
import { buildRecord, recordBytes, recordPath } from "../live-kpi.mjs";
import { publishHistory, runSummary } from "../live-kpi-history.mjs";

const ref = "refs/heads/kpi-history";
function setup(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "as-kpi-test-")));
  t.after(() => removeTree(base));
  const remote = path.join(base, "origin.git");
  const gitExe = process.env.PATH.split(path.delimiter).map(dir => path.join(dir, "git")).find(name => {
    try { fs.accessSync(name, fs.constants.X_OK); return true; } catch { return false; }
  });
  function git(args, input) {
    return execFileSync(gitExe, args, { cwd: base, input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], env: {
      PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: os.devNull, GIT_ALLOW_PROTOCOL: "file",
      GIT_AUTHOR_NAME: "test", GIT_COMMITTER_NAME: "test", GIT_AUTHOR_EMAIL: "test@example.invalid", GIT_COMMITTER_EMAIL: "test@example.invalid",
    } });
  }
  git(["init", "--bare", "--initial-branch=main", "--template=", remote]);
  const gitRemote = args => git(["--git-dir", remote, ...args]).trimEnd();
  const empty = gitRemote(["mktree"]);
  const main = gitRemote(["commit-tree", empty, "-m", "initial"]);
  gitRemote(["update-ref", "refs/heads/main", main]);
  function attempt(runAttempt) {
    const artifacts = path.join(base, "artifacts-" + runAttempt);
    fs.mkdirSync(artifacts);
    const args = { remote, artifacts, cadence: "weekly", runId: "12345", sourceCommit: "a".repeat(40), runAttempt };
    const records = {};
    for (const chain of ["10x", "openspec"]) {
      const identity = { chain, providerMode: "claude", runId: args.runId, runAttempt };
      const name = `kpi-12345-${runAttempt}-${chain}-claude`;
      const folder = path.join(artifacts, name);
      fs.mkdirSync(folder);
      const data = recordBytes(buildRecord({ ...identity, sourceCommit: "a".repeat(40), failureStage: "setup" }));
      const file = path.join(folder, "record.json");
      fs.writeFileSync(file, data);
      records[chain] = { name, file, folder, key: recordPath(identity), data };
    }
    return { args, records };
  }
  return { base, remote, gitRemote, gitExe, git, main, attempt };
}

test("history creates independent data ancestry, appends exact bytes, and reports idempotency and collisions", t => {
  const { remote, gitRemote, git, main, attempt } = setup(t);
  const a = attempt("1"), b = attempt("2");
  assert.deepEqual(publishHistory(a.args), []);
  const first = gitRemote(["rev-parse", ref]);
  assert.equal(gitRemote(["rev-list", "--parents", "-1", first]), first);
  assert.deepEqual(publishHistory(a.args), []);
  assert.equal(gitRemote(["rev-parse", ref]), first);
  assert.deepEqual(publishHistory(b.args), []);
  assert.equal(gitRemote(["rev-parse", ref + "^"]), first);
  const second = gitRemote(["rev-parse", ref]);
  fs.writeFileSync(a.records["10x"].file, recordBytes({ ...JSON.parse(a.records["10x"].data), failureStage: "launch" }));
  assert.deepEqual(publishHistory(a.args), [a.records["10x"].name]);
  assert.equal(gitRemote(["rev-parse", ref]), second);
  for (const batch of [a, b]) for (const r of Object.values(batch.records)) {
    assert.equal(git(["--git-dir", remote, "show", ref + ":" + r.key]), r.data);
  }
  assert.equal(gitRemote(["rev-parse", "main"]), main);
});

test("history publishes available valid files and rejects missing, unsafe or mismatched artifacts", t => {
  const { gitRemote, attempt } = setup(t);
  for (const [i, damage] of ["missing", "extra", "identity", "symlink", "bytes", "unknown-key"].entries()) {
    const { args, records } = attempt(String(i + 1));
    const invalid = records.openspec;
    if (damage === "missing") removeTree(invalid.folder);
    else if (damage === "extra") fs.writeFileSync(path.join(invalid.folder, "private.log"), "private");
    else if (damage === "identity") fs.writeFileSync(invalid.file, records["10x"].data);
    else if (damage === "symlink") { fs.unlinkSync(invalid.file); fs.symlinkSync(records["10x"].file, invalid.file); }
    else if (damage === "bytes") fs.appendFileSync(invalid.file, "\n");
    else fs.writeFileSync(invalid.file, JSON.stringify({ ...JSON.parse(invalid.data), private: "private" }));
    assert.deepEqual(publishHistory(args), [invalid.name]);
    assert.equal(gitRemote(["ls-tree", "--name-only", ref, "--", records["10x"].key]), records["10x"].key);
    assert.equal(gitRemote(["ls-tree", "--name-only", ref, "--", invalid.key]), "");
  }
});

test("a dispatch filter limits the expected artifacts to the selected configurations", t => {
  const { gitRemote, attempt } = setup(t);
  const a = attempt("1");
  assert.deepEqual(publishHistory({ ...a.args, chain: "10x", providerMode: "claude" }), ["unexpected-artifact"]);
  assert.equal(gitRemote(["show", `${ref}:${a.records["10x"].key}`]) + "\n", a.records["10x"].data);
  assert.throws(() => gitRemote(["show", `${ref}:${a.records.openspec.key}`]));
});

test("a lone artifact extracted without its folder is published under its own identity only", t => {
  const { base, gitRemote, attempt } = setup(t);
  const a = attempt("1");
  // download-artifact v8 writes a single pattern match directly into the download path.
  const flat = path.join(base, "flat");
  fs.mkdirSync(flat);
  fs.copyFileSync(a.records["10x"].file, path.join(flat, "record.json"));
  const args = { ...a.args, artifacts: flat };
  assert.match(runSummary({ ...args, chain: "both" }), /\| 10x \| claude \| default \/ default \| fail \| setup \|[\s\S]*\| openspec \| claude \| — \| missing or rejected \|/);
  assert.deepEqual(publishHistory({ ...args, chain: "both" }), [a.records.openspec.name]);
  assert.equal(gitRemote(["show", `${ref}:${a.records["10x"].key}`]) + "\n", a.records["10x"].data);
  assert.deepEqual(publishHistory({ ...args, chain: "openspec", providerMode: "claude" }), [a.records.openspec.name]);
});

test("the run summary lists every selected configuration and marks a missing artifact", t => {
  const { attempt } = setup(t);
  const { args, records } = attempt("1");
  fs.writeFileSync(records["10x"].file, recordBytes({ ...JSON.parse(records["10x"].data), failureStage: "dry-run" }));
  removeTree(records.openspec.folder);
  const table = runSummary(args);
  assert.match(table, /^### Live KPI run 12345 attempt 1 \(weekly\)\n/);
  assert.match(table, /\n\| 10x \| claude \| default \/ default \| dry run \| dry-run \|/);
  assert.match(table, /\n\| openspec \| claude \| — \| missing or rejected \|/);
  assert.equal(table.trim().split("\n").length, 6);
});

test("concurrent non-fast-forward rejection retries against the new tip", t => {
  const { base, remote, gitRemote, gitExe, attempt } = setup(t);
  const a = attempt("1"), b = attempt("2");
  assert.deepEqual(publishHistory(a.args), []);
  const parent = gitRemote(["rev-parse", ref]);
  const tree = gitRemote(["rev-parse", ref + "^{tree}"]);
  const competing = gitRemote(["commit-tree", tree, "-p", parent, "-m", "concurrent append"]);
  const bin = path.join(base, "bin");
  fs.mkdirSync(bin);
  const marker = path.join(base, "pushes");
  fs.writeFileSync(path.join(bin, "git"), `#!${process.execPath}
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const real = ${JSON.stringify(gitExe)}, mark = ${JSON.stringify(marker)};
const args = process.argv.slice(2);
if (args[0] === "push") {
  if (!fs.existsSync(mark)) {
    const result = spawnSync(real, ["--git-dir", ${JSON.stringify(remote)}, "update-ref", ${JSON.stringify(ref)}, ${JSON.stringify(competing)}, ${JSON.stringify(parent)}]);
    if (result.status !== 0) process.exit(2);
  }
  fs.appendFileSync(mark, "push\\n");
}
process.exit(spawnSync(real, args, { stdio: "inherit" }).status ?? 2);
`, { mode: 0o755 });
  const old = process.env.PATH;
  process.env.PATH = bin + path.delimiter + old;
  try { assert.deepEqual(publishHistory(b.args), []); }
  finally { process.env.PATH = old; }
  assert.equal(fs.readFileSync(marker, "utf8"), "push\npush\n");
  assert.equal(gitRemote(["rev-parse", ref + "^"]), competing);
  assert.equal(gitRemote(["rev-parse", ref + "^^"]), parent);
});
