// Version 1 kept its run state in <change>/agent-smith/. Archives keep that name and stay readable.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { OLD_STATE_DIR, STATE_DIR, runStateDir } from "../scripts/chains.mjs";
import { cleanupAll, entry, run, scratch, writeLog, writeMetaFile } from "./helpers.mjs";
import { chains } from "./chains.mjs";

after(cleanupAll);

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
}
