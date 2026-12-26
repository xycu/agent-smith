import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { cleanupAll, seedRun, entry as runEntry, run, readReportFile } from "./helpers.mjs";
import { runLockPath } from "../scripts/run-lock.mjs";
import { removeTree } from "../scripts/remove-tree.mjs";
import { unavailableEvidence } from "../scripts/usage.mjs";
import { chains, chainFixture } from "./chains.mjs";
import {
  SCRIPT, win, dirs, runScript, calls, assertSkip, markerOf, postWorld, methodsOf, capturedBody, TRUNCATED,
} from "./pr-comment-cases.mjs";

after(() => {
  cleanupAll();
  for (const d of dirs.splice(0)) removeTree(d);
});

for (const { id: chain } of chains) {
  test(`${chain}: a generated report's token capture limitation survives comment truncation`, { skip: win }, () => {
    const project = chainFixture(chain).makeProject();
    const step = chainFixture(chain).firstStep;
    seedRun(project, [runEntry(1, step, { usageEvidence: unavailableEvidence("capture-disabled", { source: "claude-native" }) })],
      { chain, goal: "a".repeat(70000), outcome: { action: "done" } });
    const status = run(project, ["status", project.id, "--report", "--chain", chain]);
    assert.equal(status.status, 0, status.stdout + status.stderr);
    const report = readReportFile(project);
    const summary = report.split("\n")[2];
    assert.match(summary, /^Token capture limitations: Native Claude token capture was off \(1 step\)$/);

    const w = postWorld({ id: project.id, project, report: null });
    const args = chain === "openspec" ? [project.id, "--report", status.json.report] : [project.id];
    const result = runScript(w, args);
    assert.equal(result.json?.action, "created", result.stdout + result.stderr);
    const body = capturedBody(w);
    assert.match(body, TRUNCATED);
    assert.ok(body.startsWith(`${markerOf(project.id)}\n\n# Run report: ${project.id}\n\n${summary}\n\nGoal: `));
  });
}

// ---- Phase 3: docs consistency -----------------------------------------------------

const REPO = path.resolve(path.dirname(SCRIPT), "../..");
const readRepo = (rel) => {
  const override = rel === "skills/10x-orchestrate/SKILL.md" ? process.env.SKILL_PATH
    : rel === "skills/openspec-orchestrate/SKILL.md" ? process.env.OPENSPEC_SKILL_PATH : null;
  return fs.readFileSync(override || path.join(REPO, rel), "utf8");
};

// A SKILL.md loop branch: from the line starting `- **`<name>`**` to the next line that starts with `- **` or `## `.
function branch(skill, name) {
  const lines = skill.split("\n");
  const start = lines.findIndex((l) => l.startsWith(`- **\`${name}\`**`));
  assert.ok(start >= 0, `no ${name} branch`);
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith("- **") && !lines[end].startsWith("## ")) end++;
  return lines.slice(start, end).join("\n");
}

const countOf = (text, needle) => text.split(needle).length - 1;

test("SKILL.md: every terminal branch reaches the strict durable PR-comment owner through publication", () => {
  for (const { id: chain } of chains) {
    const skill = readRepo(`skills/${chain}-orchestrate/SKILL.md`);
    for (const name of ["done", "archive", "halt"]) {
      const text = branch(skill, name);
      assert.equal(countOf(text, "do the pull request step"), 1, name);
      assert.doesNotMatch(text, /TaskList|TaskCreate/, name);
      assert.equal(countOf(text, "prComment: true"), 0, name);
    }
    const owner = skill.split("## PR comment (opt-in)")[1].split("\n## ")[0];
    assert.equal(countOf(skill, 'node "$PR_COMMENT"'), 1);
    assert.ok(owner.includes('node "$PR_COMMENT"'));
    assert.equal(countOf(skill, "`prComment: true`"), 1);
    assert.match(owner, /terminal router action has `prComment: true`/);
    assert.match(owner, /missing field or any other value authorizes no comment/);
    assert.match(owner, /Keep that action's intent across status and archive verification calls/);
    const publication = skill.split("## Pull request (always)")[1].split("\n## ")[0];
    const open = publication.indexOf('node "$OPEN_PR"');
    const comment = publication.indexOf("do the PR comment step");
    assert.ok(open >= 0 && comment >= 0 && open < comment);
    assert.match(publication, /saved terminal intent applies even when publication skips or fails/);
    assert.match(branch(skill, "halt"), /Before you STOP/);
  }
});

test("SKILL.md: PR comment section retains strict authorization and script-error fallbacks", () => {
  for (const { id: chain } of chains) {
    const skill = readRepo(`skills/${chain}-orchestrate/SKILL.md`);
    const section = skill.slice(skill.indexOf("## PR comment (opt-in)"), skill.indexOf("## Rules"));
    assert.match(section, /terminal router action has `prComment: true`/);
    assert.match(section, /Legacy or missing intent reads false/);
    assert.match(section, /If the script exits non-zero or prints no JSON object, print `PR comment: skipped, script error`/);
    assert.doesNotMatch(section, /100 characters|router does not/);
    const comment = section.split("\n## ")[0];
    assert.match(comment, /Quote the script path(?: and the change id for the shell, and the url and the report path too|, the change name, the url and the report path for the shell)/);
    assert.ok(section.includes("PR comment: skipped, no report"));
  }
});

for (const { id: chain } of chains) {
  test(`${chain}: an archived comment respects the live lock through the final request`, { skip: win }, () => {
    const w = postWorld({ project: chainFixture(chain).makeProject() });
    const root = fs.realpathSync(w.project.root);
    const live = path.join(root, chainFixture(chain).liveRoot, w.id, "orchestrate");
    const archive = path.join(root, chainFixture(chain).archiveRoot, "2026-11-19-demo", "orchestrate");
    fs.mkdirSync(path.dirname(archive), { recursive: true });
    fs.renameSync(w.project.agentDir, archive);
    const lock = path.join(w.fake, path.basename(runLockPath(live)));
    const args = [w.id, "--report", path.join(archive, "report.md")];
    const env = { TMPDIR: w.fake, EXPECTED_RUN_LOCK: lock };
    const owner = JSON.stringify({ pid: process.pid, native: { claudeSessionId: "pending" } });
    fs.writeFileSync(lock, owner);
    const refused = runScript(w, args, { env });
    assertSkip(refused, /^Execution suspended:/);
    assert.ok(refused.json.reason.includes(lock));
    assert.deepEqual(calls(w), []);
    assert.deepEqual(fs.readdirSync(w.fake).filter(f => f.endsWith(".lock")), [path.basename(lock)]);
    assert.equal(fs.readFileSync(lock, "utf8"), owner);

    fs.unlinkSync(lock); // Fixture owner releases its lock.
    const result = runScript(w, args, { env }).json;
    assert.equal(result.action, "created", JSON.stringify(result));
    assert.deepEqual(methodsOf(w), ["POST"]);
    assert.deepEqual(fs.readdirSync(w.fake).filter(f => f.endsWith(".lock")), []);
  });
}
