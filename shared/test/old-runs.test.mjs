// Version 1 kept its run state in <change>/agent-smith/. Archives keep that name and stay readable. A live run stops
// every command, the setup and the publication, which name its place and write nothing.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { CHAINS, OLD_POLICY_FILE, OLD_STATE_DIR, STATE_DIR, runStateDir } from "../scripts/chains.mjs";
import { oldRunAt } from "../scripts/run-identity.mjs";
import { cleanupAll, entry, git, gitAvailable, gitEnv, policyFile, run, scratch, writeLog, writeMetaFile } from "./helpers.mjs";
import { fixture as setupFixture, setup } from "./prepare-run-helpers.mjs";
import { projectState, success } from "./prepare-run-cases.mjs";
import { chains } from "./chains.mjs";

after(cleanupAll);

const skip = !gitAvailable() && "git is not available";
const HALT = (place) => `Change demo has an agent-smith run at ${place}. This version cannot continue it. `
  + "Finish it with the last 1.x release. If the run has ended, archive the change. Nothing was written.";

// Writes one state file of a live version 1 run and returns its path.
function oldRun(root, liveRoot, name = "meta.json", text = "{ damaged") {
  const file = path.join(root, liveRoot, "demo", OLD_STATE_DIR, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

const oldState = (project) => ({ ...project, agentDir: path.join(project.changeDir, "agent-smith") });

test("runStateDir prefers the new folder, then the old one, then the new name", () => {
  const { root } = scratch();
  assert.equal(runStateDir(root), path.join(root, STATE_DIR));
  fs.mkdirSync(path.join(root, OLD_STATE_DIR));
  assert.equal(runStateDir(root), path.join(root, OLD_STATE_DIR));
  fs.mkdirSync(path.join(root, STATE_DIR));
  assert.equal(runStateDir(root), path.join(root, STATE_DIR));
});

for (const fixture of chains) {
  const { id: chain, makeProject, archiveRoot, firstStep } = fixture;

  function oldArchive() {
    const project = oldState(makeProject());
    writeMetaFile(project, { id: project.id, goal: "old goal", host: "claude", providerMode: "claude", ...(chain === "10x" ? {} : { chain }) });
    writeLog(project, [entry(1, firstStep, { usage: { totalTokens: 600 } })]);
    fs.writeFileSync(path.join(project.agentDir, "report.md"), `# Run report: ${project.id}\n`);
    if (chain === "10x") fs.writeFileSync(path.join(project.changeDir, "change.md"), "---\nstatus: archived\narchived_at: 2026-01-01\n---\n");
    const rel = `${archiveRoot}/2026-01-01-${project.id}`;
    fs.mkdirSync(path.join(project.root, archiveRoot), { recursive: true });
    fs.renameSync(project.changeDir, path.join(project.root, rel));
    return { ...project, rel, archive: path.join(project.root, rel) };
  }

  test(`${chain}: verify-archive reads an archive of version 1 and names its report`, () => {
    const p = oldArchive();
    const args = ["verify-archive", p.id, "--chain", chain];
    fs.appendFileSync(path.join(p.archive, "agent-smith/run.jsonl"), "{bad\n");
    const old = run(p, args);
    assert.equal(old.status, 0, old.stdout);
    assert.equal(old.json.report, `${p.rel}/agent-smith/report.md`);
    assert.equal(old.json.logProblems[0].file, path.join(p.archive, "agent-smith/run.jsonl"));
    fs.mkdirSync(path.join(p.archive, "orchestrate"));
    const both = run(p, args);
    assert.equal(both.json.report, null, "the new folder wins when both exist");
    assert.equal(Object.hasOwn(both.json, "logProblems"), false);
  });

  test(`${chain}: an archive of version 1 is a side of compare`, () => {
    const p = oldArchive();
    const live = makeProject();
    writeLog(live, [entry(1, firstStep, { usage: { totalTokens: 1000 } })]);
    const res = run(p, ["compare", p.id, "--chain", chain, "--baseline", live.root]);
    assert.equal(res.status, 0, res.stdout);
    assert.equal(res.json.routed.source, "archive");
    assert.equal(res.json.routed.dir, path.join(p.archive, "agent-smith"));
    assert.equal(res.json.routed.tokens.total, 600);
    const reverse = run(live, ["compare", p.id, "--chain", chain, "--baseline", path.join(p.archive, "agent-smith")]);
    assert.equal(reverse.json.baseline.source, "folder", reverse.stdout);
    assert.equal(reverse.json.baseline.tokens.total, 600);
  });

  test(`${chain}: an archive of version 1 still owns its change name`, () => {
    const p = oldArchive();
    for (const args of [["next", p.id], ["init", p.id, "--goal", "again"]]) {
      const res = run(p, args);
      assert.equal(res.status, 1, res.stdout);
      assert.ok(res.json.reason.includes(`is archived at ${p.rel}`), res.json.reason);
    }
  });

  test(`${chain}: a live run of version 1 stops every command that works on a run, in the folder of either chain`, () => {
    for (const { liveRoot } of CHAINS) for (const name of ["meta.json", "run.jsonl"]) {
      const p = makeProject();
      const place = oldRun(p.root, liveRoot, name);
      // The message about the run comes before the one about the old policy file.
      fs.mkdirSync(path.dirname(path.join(p.root, OLD_POLICY_FILE)), { recursive: true });
      fs.writeFileSync(path.join(p.root, OLD_POLICY_FILE), "{}");
      const before = projectState(p);
      for (const args of [["init", "demo", "--goal", "x"], ["next", "demo"], ["status", "demo"], ["status", "demo", "--report"],
        ["usage", "demo", "1", "--tokens", "5"], ["risk", "demo"]]) {
        const res = run(p, [...args, "--chain", chain]);
        assert.equal(res.status, 1, res.stdout);
        assert.deepEqual(res.json, { action: "halt", reason: HALT(place) }, args.join(" "));
      }
      for (const [script, ...flags] of [["open-pr.mjs", "--chain", chain], ["pr-comment.mjs", "--report", `${fixture.liveRoot}/demo/orchestrate/report.md`]]) {
        const res = spawnSync(process.execPath, [path.resolve(import.meta.dirname, "../scripts", script), "demo", ...flags], { cwd: p.root, encoding: "utf8" });
        assert.equal(JSON.parse(res.stdout).reason, HALT(place), script);
      }
      assert.deepEqual(projectState(p), before);
      assert.equal(run(p, ["verify-archive", "demo", "--chain", chain]).json.archived, false);
    }
  });

  for (const nest of [null, "apps/widget"]) {
    const stops = (p, place) => {
      const before = projectState(p);
      assert.equal(setup(p).reason, HALT(place));
      assert.deepEqual(projectState(p), before);
    };
    const inRepo = (p, file) => path.relative(p.base, path.join(p.root, file));

    test(`${chain}: setup finds a live run of version 1 in the checkout and in every worktree (${nest})`, { skip }, () => {
      for (const { liveRoot } of CHAINS) {
        const p = setupFixture(chain, nest);
        // The scan also runs without isolation, and before the old policy file is reported.
        fs.writeFileSync(policyFile(p), JSON.stringify({ isolation: { require: false } }));
        const here = oldRun(p.root, liveRoot);
        fs.mkdirSync(path.dirname(path.join(p.root, OLD_POLICY_FILE)), { recursive: true });
        fs.writeFileSync(path.join(p.root, OLD_POLICY_FILE), "{}");
        stops(p, here);
        fs.unlinkSync(here);
        fs.unlinkSync(path.join(p.root, OLD_POLICY_FILE));
        for (const [name, args] of [["linked", ["-b", "other"]], ["detached", ["--detach"]]]) {
          const top = path.join(p.base, name);
          git(p, ["worktree", "add", "-q", ...args, top]);
          const there = oldRun(path.join(top, nest ?? ""), liveRoot, "run.jsonl");
          stops(p, there);
          fs.unlinkSync(there);
        }
        success(p, "opt-out");
      }
    });

    test(`${chain}: setup finds a committed run of version 1 on its branches, also when the worktree folder is gone (${nest})`, { skip }, () => {
      for (const [branch, prefix] of [["agent-smith/demo"], ["agent-smith/demo-baseline"], ["team/demo", "team/"]]) {
        const p = setupFixture(chain, nest);
        if (prefix) {
          fs.writeFileSync(policyFile(p), JSON.stringify({ isolation: { require: true, branchPrefix: prefix } }));
          git(p, ["add", "--", inRepo(p, p.policyFile)]);
          git(p, ["commit", "-qm", "custom prefix"]);
        }
        const top = path.join(p.base, "gone");
        git(p, ["worktree", "add", "-qb", branch, top]);
        const file = oldRun(path.join(top, nest ?? ""), fixture.liveRoot);
        git(p, ["-C", top, "add", "-A"]);
        git(p, ["-C", top, "commit", "-qm", "old run"]);
        fs.renameSync(top, `${p.base}-moved`);
        try { stops(p, `branch ${branch}, ${path.relative(top, file)}`); } finally { fs.renameSync(`${p.base}-moved`, top); }
      }
    });
  }

  test(`${chain}: an interrupted setup of version 1 stops only a setup that uses the same branch`, { skip }, () => {
    const marker = (p, branch) => path.join(p.base, ".git", `agent-smith-setup-${encodeURIComponent(branch)}.pending`);
    const p = setupFixture(chain);
    fs.writeFileSync(marker(p, "agent-smith/demo"), "{}");
    git(p, ["worktree", "add", "-qb", "agent-smith/demo", path.join(p.base, "old")]);
    success(p, "created");

    const q = setupFixture(chain);
    fs.writeFileSync(policyFile(q), JSON.stringify({ isolation: { require: true, branchPrefix: "team/" } }));
    fs.writeFileSync(marker(q, "team/demo"), "{}");
    const before = projectState(q);
    assert.equal(setup(q).reason, `An agent-smith setup of branch team/demo is not complete, see ${marker(q, "team/demo")}. Finish that setup with the last 1.x release. Nothing was written.`);
    assert.deepEqual(projectState(q), before);
  });

  test(`${chain}: setup refuses to start a run from a run worktree of version 1`, { skip }, () => {
    const p = setupFixture(chain);
    const top = path.join(p.base, "old");
    git(p, ["worktree", "add", "-qb", "agent-smith/foo", top]);
    const inside = { ...p, root: top };
    const before = projectState(p);
    assert.equal(setup(inside).reason, "Branch agent-smith/foo is a run branch of version 1. A run that starts here would publish its commits. "
      + "Start from the original project root. Nothing was written.");
    assert.deepEqual(projectState(p), before);
    success(p, "created");
  });

  test(`${chain}: a file in place of a folder of the other chain is no old run`, { skip }, () => {
    const p = setupFixture(chain);
    fs.writeFileSync(path.join(p.root, chain === "10x" ? "openspec" : "context"), "");
    assert.equal(oldRunAt(p.root, "demo"), null);
    success(p, "created");
  });

  test(`${chain}: an archived run of version 1 stops no new change`, { skip }, () => {
    const p = setupFixture(chain);
    git(p, ["checkout", "-qb", "agent-smith/demo"]);
    const file = path.join(p.root, archiveRoot, "2026-01-01-demo", OLD_STATE_DIR, "meta.json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, "{}");
    git(p, ["add", "--", path.relative(p.base, file)]);
    git(p, ["commit", "-qm", "archived old run"]);
    success(p, "created");
    const other = { ...p, id: "other", changeDir: path.join(p.root, fixture.liveRoot, "other") };
    fs.cpSync(p.changeDir, other.changeDir, { recursive: true });
    fs.writeFileSync(policyFile(p), JSON.stringify({ isolation: { require: false }, claudeCapture: { require: false } }));
    const res = run(other, ["init", "other", "--goal", "x", "--chain", chain], { env: gitEnv(p) });
    assert.equal(res.json.action, "run", res.stdout);
  });
}
