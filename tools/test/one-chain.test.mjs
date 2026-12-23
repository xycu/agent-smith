import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { chainFixture } from "../../shared/test/chains.mjs";
import {
  cleanEnv, cleanupAll, copyShared, git, gitEnv, gitInit, readMetaFile, run, scratch, writeResult,
} from "../../shared/test/helpers.mjs";

after(cleanupAll);
const source = path.resolve(import.meta.dirname, "../..");

function install(skill) {
  const { root } = scratch();
  copyShared(root);
  for (const dir of [".claude-plugin", ".codex-plugin", "agents", "hooks", "skills/" + skill]) {
    fs.cpSync(path.join(source, dir), path.join(root, dir), {
      recursive: true, filter: file => path.basename(file) !== "test",
    });
  }
  return path.join(root, "shared/scripts");
}

function snapshot(root) {
  return fs.readdirSync(root, { recursive: true }).sort().map(name => {
    const file = path.join(root, name);
    return [name, fs.statSync(file).isFile() ? fs.readFileSync(file) : null];
  });
}

for (const [chain, absent] of [["10x", "openspec"], ["openspec", "10x"]]) {
  const fixture = chainFixture(chain);
  const init = ["init", "demo", "--goal", "fix typo", "--chain", chain];
  const missing = ["init", "demo", "--goal", "fix typo", "--chain", absent];

  test(chain + " alone loads shared tests without requesting a missing fixture", () => {
    const root = path.resolve(install(fixture.skill), "../..");
    for (const dir of ["shared/test", `skills/${fixture.skill}/test`]) {
      fs.cpSync(path.join(source, dir), path.join(root, dir), { recursive: true });
    }
    // Register the suites with just this chain installed. The impossible pattern keeps test bodies
    // out of this check, so calls gated on the installed chain are fine. fake-claude is a CLI.
    const cwd = path.join(root, "shared/test");
    const modules = fs.readdirSync(cwd).filter(file => file.endsWith(".mjs") && file !== "fake-claude.mjs");
    const env = cleanEnv();
    delete env.NODE_TEST_CONTEXT;
    const result = spawnSync(process.execPath, ["--test", "--test-isolation=none", "--test-name-pattern=(?!)", ...modules], {
      cwd, env, encoding: "utf8", timeout: 30000,
    });
    assert.equal(result.status, 0, result.error?.message ?? result.stdout + result.stderr);
  });

  test(chain + " alone runs init, next and status and respects the missing chain's ownership", () => {
    const script = path.join(install(fixture.skill), "route.mjs");
    const p = fixture.makeProject();
    const before = snapshot(p.root);
    const refused = run(p, missing, { script });
    assert.equal(refused.status, 1, refused.stdout);
    assert.deepEqual(refused.json, { action: "halt", reason: "Chain " + absent + " is not installed. Nothing was written." });
    assert.deepEqual(snapshot(p.root), before);

    const first = run(p, init, { script });
    assert.equal(first.json?.action, "run", first.stdout + first.stderr);
    assert.equal(first.json.step, fixture.firstStep);
    const meta = readMetaFile(p);
    assert.equal(meta.chain, chain === "10x" ? undefined : chain);
    for (const section of ["prompts", "ruleFiles", "agentFiles", "hookFiles"]) {
      assert.match(meta.provenance.sections[section], /^[a-f0-9]{16}$/, section);
    }
    if (chain === "10x") fixture.freshPlan(p, fixture.planText());
    else fixture.writeArtifacts(p, { proposal: true, specs: 1, tasks: { open: 1 } });
    writeResult(p, { status: "done", note: "ready" });
    const next = run(p, ["next", p.id], { script });
    assert.equal(next.json?.action, "run", next.stdout + next.stderr);
    assert.equal(next.json.step, chain === "10x" ? "plan-review" : "os-apply");
    const status = run(p, ["status", p.id, "--report"], { script });
    assert.equal(status.status, 0, status.stdout + status.stderr);
    assert.equal(status.json.policyProblem, undefined);
    const steps = status.json.steps.filter(row => !row.skipped);
    assert.deepEqual(steps.map(row => row.step), [first.json.step, next.json.step]);
    assert.equal(steps[0].ok, true);
    assert.ok(fs.existsSync(path.join(p.root, status.json.report)));

    // Start the competing run with the full plugin before simulating an uninstall.
    const other = chainFixture(absent).makeProject();
    const started = run(other, missing);
    assert.equal(started.json?.action, "run", started.stdout + started.stderr);
    fs.cpSync(p.changeDir, path.join(other.root, fixture.liveRoot, p.id), {
      recursive: true, filter: file => path.basename(file) !== "agent-smith",
    });
    const existing = snapshot(other.root);
    const collision = run(other, init, { script });
    assert.equal(collision.json?.action, "halt", collision.stdout + collision.stderr);
    assert.match(collision.json.reason, absent === "10x" ? /is a 10x run/ : /is an OpenSpec run/);
    assert.deepEqual(snapshot(other.root), existing);
  });

  test(chain + " alone prepares a linked worktree and starts an isolated run", () => {
    const scripts = install(fixture.skill);
    const p = fixture.makeProject({ policy: { isolation: { require: true } } });
    gitInit(p);
    git(p, ["add", "--", "context", ...(chain === "openspec" ? ["openspec"] : [])]);
    git(p, ["commit", "-qm", "test: seed isolated change"]);
    const env = gitEnv(p);
    const setup = run(p, [p.id, "--chain", chain], { env, script: path.join(scripts, "prepare-run.mjs") });
    assert.equal(setup.json?.reason, null, setup.stdout + setup.stderr);
    const root = setup.json.runRoot;
    assert.equal(root, path.join(p.root, ".claude/worktrees/agent-smith-demo"));
    const first = run({ root }, init, { env, script: path.join(scripts, "route.mjs") });
    assert.equal(first.json?.action, "run", first.stdout + first.stderr);
    assert.equal(first.json.step, fixture.firstStep);
    assert.equal(readMetaFile({ agentDir: path.join(root, fixture.liveRoot, p.id, "agent-smith") }).isolated, true);
    assert.equal(fs.existsSync(p.agentDir), false);
  });
}
