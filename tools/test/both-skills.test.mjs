// Cases that need both skills: state and names that the two chains share, and files that must agree between them.
// Each skill's own test folder passes without the other skill.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chainFixture } from "../../shared/test/chains.mjs";
import {
  cleanupAll, copyShared, init, pluginCopy, readMetaFile, run, writeOverride,
} from "../../shared/test/helpers.mjs";
import { fixture } from "../../shared/test/prepare-run-helpers.mjs";
import { effectiveIsolation, override, success } from "../../shared/test/prepare-run-cases.mjs";
import { pluginPolicy } from "../../shared/scripts/state.mjs";
import { promptText } from "../../shared/scripts/flow.mjs";

after(cleanupAll);

const REPO = path.resolve(import.meta.dirname, "../..");
const tenx = chainFixture("10x");
const { makeProject: makeOpenspecProject, init: initOpenspec, moveToArchive } = chainFixture("openspec");
const POLICY = pluginPolicy();
const PROPOSED = { proposal: true, specs: 1, tasks: { done: 0, open: 2 } };
const exists = (project, rel) => fs.existsSync(path.join(project.root, rel));

// ---- the skill files that must agree ------------------------------------------------

test("the anti-stall section and the Bash timeout line are equal in both SKILL.md files", () => {
  const read = (skill, override) => fs.readFileSync(override || path.join(REPO, "skills", skill, "SKILL.md"), "utf8");
  const texts = [read("10x-orchestrate", process.env.SKILL_PATH), read("openspec-orchestrate", process.env.OPENSPEC_SKILL_PATH)];
  for (const pattern of [/^## Anti-stall rules\n[\s\S]*?(?=^## )/m, /^Bash timeout: .*$/m]) {
    const [a, b] = texts.map((text) => text.match(pattern)?.[0]);
    assert.ok(a, String(pattern));
    assert.equal(b, a);
  }
});

test("the policy fragments of the two skills define no step or prompt twice", () => {
  const [a, b] = ["10x-orchestrate", "openspec-orchestrate"]
    .map((skill) => JSON.parse(fs.readFileSync(path.join(REPO, "skills", skill, "policy.json"), "utf8")));
  for (const block of ["steps", "prompts"]) {
    assert.deepEqual(Object.keys(a[block]).filter((key) => Object.hasOwn(b[block], key)), [], block);
  }
});

test("a prompt reference reaches the files of either skill", () => {
  const text = (part) => promptText({ prompts: { t: [part] } }, "t");
  for (const [skill, file] of [["10x-orchestrate", "plan-review-apply.md"], ["openspec-orchestrate", "os-archive.md"]]) {
    assert.equal(text(`@${skill}/prompts/${file}`), fs.readFileSync(path.join(REPO, "skills", skill, "prompts", file), "utf8").trim());
  }
  assert.equal(text("@10x-orchestrate/prompts/advisor.md"), text("@prompts/advisor.md"));
});

test("an unreadable OpenSpec policy fragment halts init and names the file (ADR-013 Amendment 1)", () => {
  const copy = pluginCopy();
  const fragment = path.join(copy.root, "skills/openspec-orchestrate/policy.json");
  fs.writeFileSync(fragment, "{ not json");
  const project = tenx.makeProject();
  const res = run(project, ["init", project.id, "--goal", "fix typo"], { script: copy.route });
  assert.equal(res.status, 1, res.stdout);
  assert.equal(res.json.action, "halt");
  assert.equal(res.json.reason, `Cannot read ${fragment}`);
  assert.equal(fs.existsSync(path.join(project.root, "context/changes", project.id, "orchestrate/run.jsonl")), false);
});

test("a change to the OpenSpec rules moves only the ruleFiles provenance section of a 10x run", () => {
  const copy = pluginCopy();
  const record = () => {
    const project = tenx.makeProject();
    const res = run(project, ["init", project.id, "--goal", "fix typo"], { script: copy.route });
    assert.equal(res.json?.action, "run", res.stdout);
    return readMetaFile(project).provenance.sections;
  };
  const before = record();
  fs.appendFileSync(path.join(copy.root, "skills/openspec-orchestrate/rules/chain.md"), "Changed.\n");
  const after = record();
  assert.notEqual(after.ruleFiles, before.ruleFiles);
  assert.deepEqual({ ...after, ruleFiles: null }, { ...before, ruleFiles: null });
});

test("the four os- steps carry the tiers of plan, implement, impl-review and archive", () => {
  const pairs = { "os-propose": "plan", "os-apply": "implement", "os-verify": "impl-review", "os-archive": "archive" };
  const pick = ({ baseTier, minTier, maxTier, interactive }) => ({ baseTier, minTier, maxTier, interactive: interactive === true });
  for (const [step, like] of Object.entries(pairs)) assert.deepEqual(pick(POLICY.steps[step]), pick(POLICY.steps[like]), step);
});

test("policy projection follows changed shipped defaults and OpenSpec fragments", () => {
  const p = fixture();
  const plugin = path.join(p.base, "plugin");
  copyShared(plugin);
  fs.cpSync(path.join(REPO, "skills"), path.join(plugin, "skills"), { recursive: true });
  const script = path.join(plugin, "shared/scripts/prepare-run.mjs");
  const base = path.join(plugin, "shared/policy.json");
  const fragment = path.join(plugin, "skills/openspec-orchestrate/policy.json");
  fs.writeFileSync(base, JSON.stringify({ isolation: { require: false, branchPrefix: "base/" } }));
  fs.writeFileSync(fragment, JSON.stringify({ isolation: { require: true, branchPrefix: "fragment/" } }));
  override(p, { isolation: {} });
  assert.equal(effectiveIsolation(p, path.dirname(script)), true);
  assert.equal(success(p, "created", { script }).branch, "fragment/demo");
  fs.writeFileSync(fragment, JSON.stringify({ isolation: { require: false } }));
  assert.equal(effectiveIsolation(p, path.dirname(script)), false);
  success(p, "opt-out", { script });
});

test("a 10x init on an OpenSpec run halts and writes nothing", () => {
  const project = makeOpenspecProject();
  assert.equal(initOpenspec(project, "Add a thing").status, 0);
  const metaBefore = fs.readFileSync(path.join(project.agentDir, "meta.json"), "utf8");
  for (const extra of [[], ["--chain", "10x"]]) {
    const res = init(project, "Add a thing", extra);
    assert.equal(res.status, 1, res.stdout);
    assert.equal(res.json.action, "halt");
    assert.match(res.json.reason, /OpenSpec run/);
  }
  assert.equal(exists(project, "context/changes/demo"), false);
  assert.equal(fs.readFileSync(path.join(project.agentDir, "meta.json"), "utf8"), metaBefore);
});

test("--chain 10x on an OpenSpec run halts", () => {
  const project = makeOpenspecProject(PROPOSED);
  assert.equal(initOpenspec(project, "Add a thing").status, 0);
  for (const cmd of ["next", "status", "risk", "verify-archive"]) {
    const res = run(project, [cmd, "demo", "--chain", "10x"]);
    assert.equal(res.status, 1, `${cmd}: ${res.stdout}`);
    assert.match(res.json.reason, /--chain 10x does not apply/, cmd);
  }
  assert.equal(exists(project, "context/changes/demo"), false);
});

test("damaged OpenSpec metadata halts inference while explicit status and archive verification remain available", () => {
  const project = makeOpenspecProject(PROPOSED);
  const first = initOpenspec(project, "Add a thing");
  assert.equal(first.status, 0, first.stdout);
  assert.equal(first.json.action, "run");
  const file = path.join(project.agentDir, "meta.json");
  fs.writeFileSync(file, "[]");
  for (const args of [["status", "demo"], ["init", "demo"], ["next", "demo", "--chain", "10x"]]) {
    const res = run(project, args);
    assert.equal(res.status, 1, res.stdout);
    assert.equal(res.json.action, "halt");
    assert.ok(res.json.reason.includes(`${file}: Expected a JSON object`), res.stdout);
  }
  const plain = run(project, ["status", "demo", "--chain", "openspec"]);
  assert.equal(plain.status, 0, plain.stdout);
  assert.equal(plain.json.host, null);
  assert.equal(plain.json.providerMode, null);
  assert.equal(plain.json.steps[0].step, first.json.step);
  assert.ok(plain.json.metadataProblem.includes(`${file}: Expected a JSON object`));

  const args = ["verify-archive", "demo"];
  const live = run(project, [...args, "--chain", "openspec"]);
  assert.equal(live.status, 1, live.stdout);
  assert.equal(live.json.archived, false);
  const archive = "openspec/changes/archive/2026-02-03-demo";
  moveToArchive(project, "2026-02-03");
  const inferred = run(project, args);
  assert.equal(inferred.status, 1, inferred.stdout);
  assert.equal(inferred.json.action, "halt");
  assert.ok(inferred.json.reason.includes(`${path.join(project.root, archive, "orchestrate/meta.json")}: Expected a JSON object`));
  const verified = run(project, [...args, "--chain", "openspec"]);
  assert.equal(verified.status, 0, verified.stdout);
  assert.equal(verified.json.archived, true);
  assert.equal(verified.json.path, archive);

  const tenxArchive = path.join(project.root, "context/archive/2026-02-04-demo");
  fs.mkdirSync(path.join(tenxArchive, "orchestrate"), { recursive: true });
  fs.writeFileSync(path.join(tenxArchive, "change.md"), "---\nstatus: archived\narchived_at: 2026-02-04\n---\n");
  fs.writeFileSync(path.join(tenxArchive, "orchestrate/meta.json"), "[]");
  const collision = run(project, args);
  assert.equal(collision.status, 0, collision.stdout);
  assert.equal(collision.json.archived, true);
  assert.equal(collision.json.path, "context/archive/2026-02-04-demo");
});

test("a 10x change that reuses the name of an archived OpenSpec run is a 10x run", () => {
  const project = makeOpenspecProject(PROPOSED);
  assert.equal(initOpenspec(project, "Add a thing").status, 0);
  moveToArchive(project, "2026-02-03");
  fs.mkdirSync(project.tenxChangeDir, { recursive: true });
  fs.writeFileSync(path.join(project.tenxChangeDir, "change.md"), "---\nchange_id: demo\nstatus: planned\n---\n");
  writeOverride({ ...project, policyFile: chainFixture("10x").policyPath });
  const res = run(project, ["init", "demo", "--goal", "Add a thing"]);
  assert.equal(res.status, 0, res.stdout);
  assert.equal(res.json.action, "run");
  assert.equal(res.json.step, "plan");
  const meta = JSON.parse(fs.readFileSync(path.join(project.tenxChangeDir, "orchestrate/meta.json"), "utf8"));
  assert.equal(meta.chain, undefined);
  for (const args of [["status", "demo"], ["status", "demo", "--chain", "10x"]]) {
    const status = run(project, args);
    assert.equal(status.status, 0, status.stdout);
    assert.equal(status.json.openspec, undefined);
    assert.equal(status.json.steps[0].step, "plan");
  }
});

test("a policy file of one chain does not reach a run of the other chain", () => {
  for (const [chain, other] of [["10x", "openspec"], ["openspec", "10x"]]) {
    const { makeProject, init: start, firstStep } = chainFixture(chain);
    const plain = start(makeProject(), "fix typo").json;
    const project = makeProject();
    writeOverride({ root: project.root, policyFile: chainFixture(other).policyPath },
      { ladder: [{ model: "other", effort: "low" }], limits: { maxTotalSteps: "broken" }, prices: { usdPerMillionTokens: { opus: 5 } } });
    const first = start(project, "fix typo");
    assert.equal(first.status, 0, first.stdout);
    assert.deepEqual([first.json.step, first.json.model, first.json.effort], [firstStep, plain.model, plain.effort]);
    const status = run(project, ["status", "demo", "--chain", chain]).json;
    assert.equal(status.policyProblem, undefined);
    assert.equal(status.cost, undefined);
  }
});

test("an archived 10x change that reuses the name of an archived OpenSpec run is verified as 10x", () => {
  const project = makeOpenspecProject(PROPOSED);
  assert.equal(initOpenspec(project, "Add a thing").status, 0);
  moveToArchive(project, "2026-02-03");
  const tenxArchive = path.join(project.root, "context/archive/2026-02-04-demo");
  fs.mkdirSync(tenxArchive, { recursive: true });
  fs.writeFileSync(path.join(tenxArchive, "change.md"), "---\nchange_id: demo\nstatus: archived\narchived_at: 2026-02-04\n---\n");
  // The 10x skill never passes --chain, so its verify-archive must reach the 10x archive folder.
  for (const args of [["verify-archive", "demo", "--path", "context/archive/2026-02-04-demo"], ["verify-archive", "demo", "--chain", "10x"]]) {
    const res = run(project, args);
    assert.equal(res.status, 0, res.stdout);
    assert.equal(res.json.archived, true, res.stdout);
    assert.equal(res.json.path, "context/archive/2026-02-04-demo");
  }
  // The OpenSpec skill always passes --chain openspec and still reaches its own archive folder.
  const os = run(project, ["verify-archive", "demo", "--chain", "openspec"]);
  assert.equal(os.status, 0, os.stdout);
  assert.equal(os.json.archived, true, os.stdout);
  assert.equal(os.json.path, "openspec/changes/archive/2026-02-03-demo");
});
