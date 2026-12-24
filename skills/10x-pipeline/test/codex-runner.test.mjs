// Fake-CLI contracts. Real permission capability is verified separately with a model-free sandbox probe.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { setTimeout } from "node:timers/promises";
import {
  cleanupAll, run, writeResult, readLogEntries, readReportFile, entry, gitInit, commitFiles, git, gitEnv,
} from "../../../shared/test/helpers.mjs";
import { codexChildEnv } from "../../../shared/scripts/run-codex.mjs";
import { PERMISSION_PROBE } from "../../../shared/scripts/permission-probe.mjs";
import { removeTree } from "../../../shared/scripts/remove-tree.mjs";
import { CODEX_FAMILIES, newestModel } from "../../../shared/scripts/runner-toolkit.mjs";
import {
  codexFixture, execute, calls, discoveryCalls, setMode, startRunner, waitForFile, runnerLeftovers,
} from "../../../shared/test/codex-helpers.mjs";
import { planText, freshPlan as writePlan } from "./fixture.mjs";
import {
  PRESET, modelLadder, assertNativeSuspension, reply, archiveFixture,
} from "../../../shared/test/codex-runner-cases.mjs";

after(cleanupAll);
const modelRow = (model, efforts, hidden = false) => ({
  model, hidden, supportedReasoningEfforts: efforts.map(reasoningEffort => ({ reasoningEffort })),
});
const agent = { type: "item.completed", item: { type: "agent_message", text: reply } };

for (const [label, mode, ok, retainsLock, tokens] of [
  ["latest cumulative snapshot", { reply, events: [agent, { type: "turn.completed", usage: { input_tokens: 50, output_tokens: 5 } }, { type: "turn.completed", usage: { input_tokens: 100, output_tokens: 10 } }] }, true, false, 110],
  ["missing usage", { reply, events: [agent, { type: "turn.completed" }] }, true, false],
  ["negative usage", { reply, events: [agent, { type: "turn.completed", usage: { input_tokens: -1, output_tokens: 2 } }] }, true, false],
  ["unsafe usage", { reply, events: [agent, { type: "turn.completed", usage: { input_tokens: 9007199254740992, output_tokens: 2 } }] }, true, false],
  ["overflowing total", { reply, events: [agent, { type: "turn.completed", usage: { input_tokens: Number.MAX_SAFE_INTEGER, output_tokens: 2 } }] }, true, false],
  ["last malformed RESULT", { reply: reply + "\nRESULT: broken" }, false, false],
  ["missing RESULT", { reply: "No result" }, false, false],
  ["model-authored accounting is replaced", { reply: 'RESULT: {"status":"done","usage":{"totalTokens":1,"toolUses":999},"usageEvidence":{"status":"verified","path":"/private-source"}}' }, true, false, 110],
  ["RESULT array", { reply: "RESULT: []" }, false, false],
  ["child self-declared orchestration fault", { reply: 'RESULT: {"status":"orchestrator-error"}' }, true, false, 110],
  ["nonzero exit after plausible result", { code: 1 }, false, false],
  ["missing completed turn", { reply, events: [agent] }, false, true],
  ["later failed turn", { reply, events: [agent, { type: "turn.completed" }, { type: "turn.failed" }] }, false, false],
  ["later interrupted turn", { reply, events: [agent, { type: "turn.completed" }, { type: "turn.interrupted" }] }, false, true],
  ["later unfinished turn", { reply, events: [agent, { type: "turn.completed" }, { type: "turn.started" }] }, false, true],
  ["reply from an earlier turn", { reply: "No result", events: [
    { type: "item.completed", item: { type: "agent_message", text: "No result" } },
    { type: "turn.completed" }, { type: "turn.started" }, { type: "turn.completed" },
  ] }, false, true],
  ["different final file", { fileReply: reply + "\nRESULT: {}" }, false, true],
  ["valid unsuccessful child result", { reply: 'RESULT: {"status":"failed","note":"check failed","signals":{"needsHuman":"review"}}' }, true, false, 110],
]) {
  test(`completion boundary accepts ${label} only when evidence is valid`, () => {
    const w = codexFixture("10x", { mode });
    const result = execute(w);
    assert.equal(result.json.launched, true, result.stdout);
    assert.equal(result.json.completed, ok, result.stdout);
    if (ok) {
      assert.equal(result.json.usage.totalTokens, tokens);
      assert.deepEqual(result.json.result.usage, result.json.usage);
      assert.deepEqual(result.json.result.usageEvidence, result.json.usageEvidence);
      assert.equal(result.json.usageEvidence.status, tokens === undefined ? "unavailable" : "verified");
      assert.doesNotMatch(JSON.stringify(result.json.result.usageEvidence), /private-source/);
      assert.equal(Object.hasOwn(result.json.result.usage, "toolUses"), false);
    }
    if (label === "child self-declared orchestration fault") assert.equal(result.json.result.status, "unknown");
    if (label === "valid unsuccessful child result") assert.equal(result.json.result.status, "failed");
    if (!ok) assert.equal(result.json.result, null);
    assert.equal(runnerLeftovers(w).filter(name => name.endsWith(".lock")).length, retainsLock ? 1 : 0);
  });
}

test("an oversized completed JSONL record is refused with bounded diagnostics", () => {
  const w = codexFixture("10x", { mode: { fragmentSize: 65536,
    events: [{ type: "item.completed", item: { type: "agent_message", text: "x".repeat(8 * 1024 * 1024) } }, { type: "turn.completed" }] } });
  const result = execute(w);
  assert.equal(result.json.launched, true);
  assert.equal(result.json.completed, false);
  assert.match(result.json.reason, /oversized event/);
  assert.ok(result.stdout.length < 1000);
  assert.equal(runnerLeftovers(w).filter(name => name.endsWith(".lock")).length, 1);
});

test("SIGTERM grace expires while the fake child is held and awaits SIGKILL close", async (t) => {
  const w = codexFixture("10x", { mode: { hold: true, holdUntilRelease: true } });
  const running = startRunner(w, { terminationGraceMs: 750 });
  let childCollected = false;
  t.after(() => {
    if (childCollected) return;
    const model = calls(w.fixture).find(call => call.args[0] === "exec");
    if (model) {
      try { process.kill(model.pid, "SIGKILL"); }
      catch (error) { if (error.code !== "ESRCH") throw error; }
    }
    if (running.child.exitCode === null && running.child.signalCode === null) running.child.kill("SIGKILL");
    return Promise.race([running.closed, setTimeout(2000, null, { ref: false })]);
  });
  const ready = path.join(w.fixture, "ready");
  await waitForFile(ready);
  const pid = Number(fs.readFileSync(ready, "utf8"));
  const args = calls(w.fixture).find(call => call.args[0] === "exec").args;
  const temp = path.dirname(args[args.indexOf("-o") + 1]);
  assert.equal(fs.existsSync(temp), true);
  const start = performance.now();
  assert.equal(running.child.kill("SIGTERM"), true);
  const result = await Promise.race([running.closed, setTimeout(4000, null, { ref: false })]);
  assert.ok(result && performance.now() - start < 4000, "runner must close within the shortened grace deadline");
  assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
  childCollected = true;
  assert.equal(fs.readFileSync(path.join(w.fixture, "terminating"), "utf8"), "yes");
  assert.equal(result.code, 1, result.stdout + result.stderr);
  assert.equal(result.signal, null);
  assert.equal(result.json.launched, true);
  assert.equal(result.json.completed, false);
  assert.equal(result.json.result, null);
  assert.equal(result.json.exitCode, null);
  assert.equal(result.json.signal, "SIGKILL");
  assert.match(result.json.reason, /Execution cancelled by SIGTERM/);
  assertNativeSuspension(w, result.json.reason);
  assert.equal(fs.existsSync(temp), false);
});

test("Codex rechecks policy, skill, template and advisor after preflight", () => {
  for (const drift of ["policy", "skill", "template", "advisor"]) {
    const w = codexFixture();
    let changeAfterPreflight;
    if (drift === "policy") {
      changeAfterPreflight = { file: path.join(w.project.root, "context/foundation/agent-smith-policy.json"), content: "[]" };
    } else {
      const log = readLogEntries(w.project);
      log.at(-1)[drift] = drift === "advisor" ? true : "changed-" + drift;
      changeAfterPreflight = { file: path.join(w.project.agentDir, "run.jsonl"), content: log.map(e => JSON.stringify(e)).join("\n") + "\n" };
    }
    setMode(w, { changeAfterPreflight });
    const res = execute(w);
    assert.equal(res.json.launched, false, res.stdout);
    assert.match(res.json.reason, drift === "policy" ? /policy keys/ : /changed during preflight/);
    assert.equal(calls(w.fixture).some(c => c.args[0] === "exec"), false);
  }
});

test("Codex chooses the numerically newest visible model of the requested family and effort", () => {
  assert.deepEqual(CODEX_FAMILIES, ["luna", "sol", "terra", "astra"]);
  const rows = [
    modelRow("gpt-6.10-astra", ["high"]),
    modelRow("gpt-6.9-astra", ["high", "medium"]),
    modelRow("gpt-6-astra", ["low"]),
    modelRow("gpt-6.1-astra", ["low"]),
    modelRow("gpt-7-astra", ["high"], true),
    modelRow("gpt-8-sol", ["high"]),
    modelRow("gpt-8-astra-preview", ["high"]),
    modelRow("gpt-8-astra\n", ["high"]),
    modelRow("gpt-8.1-astra", []),
    { model: "gpt-9-astra" },
  ];
  assert.equal(newestModel(rows, "astra", "high"), "gpt-6.10-astra");
  assert.equal(newestModel(rows, "astra", "medium"), "gpt-6.9-astra");
  assert.equal(newestModel(rows, "astra", "low"), "gpt-6.1-astra");
  assert.equal(newestModel(rows, "astra", "max"), null);
  assert.equal(newestModel([], "astra", "high"), null);
});

test("Codex discovers the skill and model in one base-profile session and records the launched slug", () => {
  const profile = "existing-profile";
  const w = codexFixture("10x", {
    policy: { ladder: modelLadder("astra"), codex: { profile } },
    mode: { reply: 'RESULT: {"status":"done","resolvedModel":"child-claim"}' },
  });
  const result = execute(w);
  assert.equal(result.json.completed, true, result.stdout + result.stderr);
  assert.equal(result.json.resolvedModel, "gpt-6.3-astra");
  assert.equal(result.json.result.resolvedModel, "gpt-6.3-astra");
  const discovery = discoveryCalls(w.fixture);
  assert.deepEqual(discovery.map(call => call.method), ["initialize", "initialized", "skills/list", "model/list"]);
  assert.ok(discovery.every(call => call.args.join(" ") === "app-server --stdio"));
  const [probe, model] = calls(w.fixture);
  assert.equal(probe.discoveries, discovery.length, "discovery ran before the sandbox");
  assert.equal(model.args[model.args.indexOf("-p") + 1], profile);
  assert.equal(model.args[model.args.indexOf("-m") + 1], "gpt-6.3-astra");

  writePlan(w.project, planText());
  writeResult(w.project, result.json.result);
  const next = run(w.project, ["next", w.project.id], { env: w.env });
  assert.equal(next.json.action, "run", next.stdout);
  const entry = readLogEntries(w.project).find(row => row.n === w.action.n);
  assert.equal(entry.model, "astra");
  assert.equal(entry.result.resolvedModel, "gpt-6.3-astra");
  const status = run(w.project, ["status", w.project.id, "--report"], { env: w.env });
  assert.equal(status.status, 0, status.stdout);
  const step = status.json.steps.find(row => row.n === w.action.n);
  assert.equal(step.model, "astra");
  assert.equal(step.resolvedModel, "gpt-6.3-astra");
  assert.match(readReportFile(w.project), /\| openai \| astra \(gpt-6\.3-astra\) \|/);
});

function withoutSkill(model) {
  return codexFixture("10x", { policy: { ladder: modelLadder(model), steps: { plan: { skill: null } } } });
}

test("a step without a skill discovers families only and skips discovery for an exact slug", () => {
  for (const [model, methods, expected] of [
    ["astra", ["initialize", "initialized", "model/list"], "gpt-6.9-astra"],
    ["gpt-6.2-astra", [], "gpt-6.2-astra"],
  ]) {
    const w = withoutSkill(model);
    setMode(w, { models: [modelRow("gpt-6.10-astra", []), modelRow("gpt-6.9-astra", [w.action.effort])] });
    const result = execute(w);
    assert.equal(result.json.completed, true, result.stdout + result.stderr);
    assert.deepEqual(discoveryCalls(w.fixture).map(call => call.method), methods);
    const [probe, exec] = calls(w.fixture);
    assert.equal(probe.discoveries, methods.length);
    assert.equal(exec.args[exec.args.indexOf("-m") + 1], expected);
  }
});

test("a resolved model survives an app-server that only exits on the discovery timeout", () => {
  const w = withoutSkill("astra");
  setMode(w, { lingeringDiscovery: true });
  const result = execute(w);
  assert.equal(result.json.completed, true, result.stdout + result.stderr);
  assert.equal(result.json.resolvedModel, "gpt-6.3-astra");
});

test("model discovery refuses before sandbox and exec on an empty, failed, oversized or paginated catalog", () => {
  for (const [withSkill, mode, reason] of [
    [true, { models: [] }, /^Codex lists no astra model that supports effort \w+\. Set an exact model in the ladder\. No model launched\.$/],
    [true, { modelListError: true }, /Codex output: Codex toolkit discovery failed/],
    [false, { modelListError: true }, /Codex output: Codex toolkit discovery failed/],
    [false, { oversizedDiscovery: true }, /Codex output: Codex toolkit discovery exceeded its output limit/],
    [true, { modelNextCursor: "another-page" }, /Codex output: Codex returned a paginated model list/],
  ]) {
    const w = withSkill ? codexFixture("10x", { policy: { ladder: modelLadder("astra") } }) : withoutSkill("astra");
    setMode(w, mode);
    const result = execute(w);
    assert.equal(result.json.launched, false, result.stdout);
    assert.equal(result.json.result, null);
    assert.match(result.json.reason, reason);
    if (!mode.models) assert.match(result.json.reason, /^Codex cannot list models for astra\. No model launched\./);
    assert.deepEqual(calls(w.fixture), []);
    assert.equal(discoveryCalls(w.fixture).at(-1).method, "model/list");
    assert.deepEqual(runnerLeftovers(w), []);
  }
});

test("the sandboxed permission probe writes only synchronously", () => {
  // On Linux, Codex's seccomp filter drops a sandboxed Node child's async writes to Node's socketpair stdio.
  const sources = [PERMISSION_PROBE, fs.readFileSync(new URL("../../../shared/scripts/run-codex.mjs", import.meta.url), "utf8").match(/fs\.writeFileSync\(probe, ([\s\S]*?)\+ PERMISSION_PROBE/)[1]];
  for (const source of sources) assert.doesNotMatch(source, /process\.(stdout|stderr)\.write|console\./);
});

test("codexChildEnv drops GitHub token variables in any case and keeps the rest", () => {
  const tokens = ["GH_TOKEN", "GITHUB_TOKEN", "GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN"];
  const kept = { PATH: "/bin", GH_HOST: "github.example", OPENAI_API_KEY: "key", CODEX_TEST_KEEP: "1" };
  const input = { ...kept, ...Object.fromEntries([...tokens, ...tokens.map(name => name.toLowerCase())].map(name => [name, "secret"])) };
  const copy = { ...input };
  assert.deepEqual(codexChildEnv(input), kept);
  assert.deepEqual(input, copy, "the input is not mutated");
});

// The per-run gitdir grant (#281): name resolution, the no-grant cases and identical sandbox and exec argv.
// git: "linked" makes the run root a linked worktree of a sibling repository, as an isolated run is; "plain" a main checkout.
function grantFixture(permissions = null, { git: repo = "linked", mainName = "main-repo" } = {}) {
  const w = codexFixture("10x", { policy: { ...PRESET, codex: { profile: null, permissions } } });
  if (repo === "plain") gitInit(w.project);
  if (repo === "linked") {
    const main = { base: path.join(w.project.base, mainName) };
    const linked = path.join(main.base, "linked");
    fs.mkdirSync(main.base);
    gitInit(main);
    commitFiles(main, ["seed.txt"]);
    git(main, ["worktree", "add", "--quiet", "--detach", "--no-checkout", linked, "HEAD"]);
    fs.renameSync(path.join(linked, ".git"), path.join(w.project.root, ".git"));
    fs.rmdirSync(linked);
    git(main, ["worktree", "repair", w.project.root]);
  }
  fs.mkdirSync(w.env.CODEX_HOME, { recursive: true });
  return w;
}
const runGitDir = w => fs.realpathSync(git(w.project, ["rev-parse", "--absolute-git-dir"]).trim());
const commonDir = w => fs.realpathSync(git(w.project, ["rev-parse", "--path-format=absolute", "--git-common-dir"]).trim());
// The gitdir, then the shared objects, refs and logs (when present); never the whole common dir.
const grantPaths = (w, names = ["objects", "refs", "logs"]) => [runGitDir(w), ...names.map(name => path.join(commonDir(w), name))];
const projectConfig = w => path.join(w.project.root, ".codex/config.toml");
const homeConfig = w => path.join(w.env.CODEX_HOME, "config.toml");
function writeConfig(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
function mkfifo(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  assert.equal(spawnSync("mkfifo", [file]).status, 0);
}
function grantArgs(w) {
  const records = calls(w.fixture);
  assert.deepEqual(records.map(call => call.args[0]), ["sandbox", "exec"]);
  return records.map(call => call.args.flatMap((arg, i) => arg.startsWith("permissions.") ? [[call.args[i - 1], arg]] : []));
}
function assertGrant(w, result, profile, paths = grantPaths(w)) {
  assert.equal(result.json.completed, true, result.stdout + result.stderr);
  assert.deepEqual(result.json.preflight.grant, { profile, paths });
  const table = paths.map(p => `${JSON.stringify(p)}="write"`).join(",");
  const expected = [["-c", `permissions.${profile}.filesystem={${table}}`]];
  assert.deepEqual(grantArgs(w), [expected, expected], "sandbox and exec carry the same grant");
}
function assertNoGrant(w, result) {
  assert.equal(result.json.completed, true, result.stdout + result.stderr);
  assert.equal(result.json.preflight.grant, null);
  assert.deepEqual(grantArgs(w), [[], []]);
}

test("the gitdir grant names the project config profile, then CODEX_HOME's, and codex.permissions beats both", () => {
  const project = grantFixture();
  writeConfig(projectConfig(project), 'model = "x"\ndefault_permissions = "project-profile" # trailing comment\n[permissions.project-profile]\n');
  writeConfig(homeConfig(project), 'default_permissions = "home-profile"\n');
  assertGrant(project, execute(project), "project-profile");

  const home = grantFixture();
  const target = path.join(home.project.base, "dotfiles/codex.toml");
  writeConfig(target, 'default_permissions = "home-profile"\n');
  fs.symlinkSync(target, homeConfig(home));
  assertGrant(home, execute(home), "home-profile");

  const policy = grantFixture("policy-profile");
  writeConfig(projectConfig(policy), 'default_permissions = "project-profile"\n');
  writeConfig(homeConfig(policy), 'default_permissions = "home-profile"\n');
  assertGrant(policy, execute(policy), "policy-profile");
});

test("no permissions name, a builtin name, an unsafe config file or no gitdir passes no grant and never hangs", { skip: process.platform === "win32" && "no FIFOs" }, () => {
  const cases = [
    () => {},
    w => writeConfig(homeConfig(w), "default_permissions = 'single-quoted'\n"),
    w => writeConfig(homeConfig(w), '# default_permissions = "commented"\n'),
    w => writeConfig(homeConfig(w), '[profiles.x]\ndefault_permissions = "table-scoped"\n'),
    w => writeConfig(homeConfig(w), 'default_permissions = ":workspace"\n'),
    w => writeConfig(homeConfig(w), 'default_permissions = "dotted.name"\n'),
    w => writeConfig(homeConfig(w), `default_permissions = "too-large"\n${"#".repeat(64 * 1024)}\n`),
    w => mkfifo(projectConfig(w)),
    w => fs.mkdirSync(projectConfig(w), { recursive: true }),
    w => {
      const target = path.join(w.project.base, "elsewhere.toml");
      writeConfig(target, 'default_permissions = "linked"\n');
      fs.mkdirSync(path.dirname(projectConfig(w)), { recursive: true });
      fs.symlinkSync(target, projectConfig(w));
    },
    w => mkfifo(homeConfig(w)),
    w => fs.mkdirSync(homeConfig(w)),
  ];
  for (const setup of cases) {
    const w = grantFixture();
    setup(w);
    assertNoGrant(w, execute(w));
  }
  const noGitDir = grantFixture("policy-profile", { git: false });
  assertNoGrant(noGitDir, execute(noGitDir));
  // A main checkout's gitdir is the common dir, which the runner never grants.
  const mainCheckout = grantFixture("policy-profile", { git: "plain" });
  assertNoGrant(mainCheckout, execute(mainCheckout));
});

// Git accepts an executable file in place of objects or refs, so rev-parse still resolves while the directory is gone.
function replaceWithFile(dir) {
  removeTree(dir);
  fs.writeFileSync(dir, "", { mode: 0o755 });
}

test("the grant holds exactly gitdir, objects, refs and logs, drops logs when absent and refuses a missing objects or refs", () => {
  const w = grantFixture("policy-profile");
  const result = execute(w);
  assertGrant(w, result, "policy-profile");
  assert.equal(result.json.preflight.grant.paths.length, 4);
  for (const name of ["hooks", "config", "info"]) {
    assert.ok(!result.json.preflight.grant.paths.includes(path.join(commonDir(w), name)), name);
  }
  assert.ok(!result.json.preflight.grant.paths.includes(commonDir(w)), "never the whole common dir");

  const noLogs = grantFixture("policy-profile");
  removeTree(path.join(commonDir(noLogs), "logs"));
  assertGrant(noLogs, execute(noLogs), "policy-profile", grantPaths(noLogs, ["objects", "refs"]));

  for (const name of ["objects", "refs"]) {
    const missing = grantFixture("policy-profile");
    replaceWithFile(path.join(commonDir(missing), name));
    assertNoGrant(missing, execute(missing));
    setMode(missing, { preflightFailure: true });
    assert.ok(execute(missing).json.reason.endsWith("No model launched. No gitdir grant (no common subdirectory); set codex.permissions to a custom profile name."), name);
  }

  const control = grantFixture("policy-profile", { mainName: "main\x01repo" });
  assertNoGrant(control, execute(control));
});

test("the permission probe writes only the granted dirs and passes with a read-only common root", { skip: process.getuid?.() === 0 || process.platform === "win32" }, () => {
  const w = grantFixture("policy-profile");
  const common = commonDir(w);
  const probe = path.join(w.project.base, "permission-probe.mjs");
  fs.writeFileSync(probe, PERMISSION_PROBE);
  const runProbe = () => spawnSync(process.execPath, [probe, w.project.root, fs.mkdtempSync(path.join(w.project.base, "probe-"))],
    { cwd: w.project.root, env: gitEnv(w.project), encoding: "utf8", timeout: 30000 });
  const modes = new Map([common, ...["objects", "logs"].map(name => path.join(common, name))].map(dir => [dir, fs.statSync(dir).mode & 0o7777]));
  const readOnly = dir => fs.chmodSync(dir, modes.get(dir) & ~0o222);
  const restore = dir => { if (fs.existsSync(dir)) fs.chmodSync(dir, modes.get(dir)); };
  try {
    readOnly(common);
    const ok = runProbe();
    assert.equal(ok.status, 0, ok.stderr);
    const proof = JSON.parse(ok.stdout);
    assert.match(proof.commit, /^[0-9a-f]{40,}$/);
    assert.equal(proof.commonDir, common);
    // With the root still read-only, each granted dir is still proved.
    for (const name of ["objects", "logs"]) {
      const dir = path.join(common, name);
      readOnly(dir);
      try { assert.notEqual(runProbe().status, 0, `${name} is still proved`); } finally { restore(dir); }
    }
    // Removing logs needs a writable root; an absent logs is skipped.
    restore(common);
    removeTree(path.join(common, "logs"));
    readOnly(common);
    const noLogs = runProbe();
    assert.equal(noLogs.status, 0, noLogs.stderr);
  } finally { for (const dir of modes.keys()) restore(dir); }
});

// Runs the probe as both runners do. env: extra variables, for example a global Git config or a git wrapper on PATH.
function commitProof(w, env = {}) {
  const probe = path.join(w.project.base, "permission-probe.mjs");
  fs.writeFileSync(probe, PERMISSION_PROBE);
  const scratch = fs.mkdtempSync(path.join(w.project.base, "probe-"));
  return spawnSync(process.execPath, [probe, w.project.root, scratch],
    { cwd: w.project.root, env: { ...gitEnv(w.project), PROBE_SCRATCH: scratch, ...env }, encoding: "utf8", timeout: 30000 });
}

test("the commit proof needs no write to a .git/config or .git/hooks path", { skip: process.platform === "win32" }, () => {
  // The Claude Code sandbox denies these paths in every directory named .git below the project.
  const w = grantFixture();
  const bin = path.join(w.project.base, "git-wrapper");
  const real = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "git"), `#!/bin/sh
"${real}" "$@" || exit $?
denied=$(find "$PROBE_SCRATCH" -path "*/.git/config" -o -path "*/.git/hooks/*")
[ -z "$denied" ] || { echo "$denied: Operation not permitted" >&2; exit 1; }
`, { mode: 0o755 });
  const res = commitProof(w, { PATH: bin + path.delimiter + process.env.PATH });
  assert.equal(res.status, 0, res.stderr);
  assert.match(JSON.parse(res.stdout).commit, /^[0-9a-f]{40,}$/);
});

test("the commit proof signs exactly when the run root's commits sign", { skip: process.platform === "win32" }, () => {
  const w = grantFixture();
  const global = path.join(w.project.base, "global.gitconfig");
  const config = (...args) => git(w.project, ["-C", w.project.root, "config", ...args]);
  // A signing program that always fails stands in for a key the sandbox denies.
  fs.writeFileSync(global, "[commit]\n\tgpgsign\n[gpg]\n\tprogram = false\n");
  const inherited = commitProof(w, { GIT_CONFIG_GLOBAL: global });
  assert.notEqual(inherited.status, 0, "signing from the global config is proved");
  assert.match(inherited.stderr, /gpg failed to sign/);
  config("commit.gpgsign", "false");
  const off = commitProof(w, { GIT_CONFIG_GLOBAL: global });
  assert.equal(off.status, 0, off.stderr);
  config("commit.gpgsign", "true");
  config("gpg.program", "false");
  assert.notEqual(commitProof(w).status, 0, "signing from the repository config is proved");
});

test("a legacy pending entry and action without permissions still match and resolve the name from config", () => {
  const w = grantFixture();
  writeConfig(homeConfig(w), 'default_permissions = "home-profile"\n');
  // A null codex.permissions is omitted, so new entries and actions have the legacy shape.
  assert.equal(Object.hasOwn(readLogEntries(w.project).at(-1), "permissions"), false);
  assert.equal(Object.hasOwn(w.action, "permissions"), false);
  assert.equal(execute(w, { ...w.action, permissions: "other" }).json.launched, false, "a changed name refuses");
  assert.deepEqual(calls(w.fixture), []);
  assertGrant(w, execute(w, { ...w.action, permissions: null }), "home-profile");
});

// The refusal detail (#281): the grant status and a bounded, sanitized tail of the preflight's stderr.
function refusal(w, preflightStderr) {
  setMode(w, { preflightFailure: true, ...(preflightStderr === undefined ? {} : { preflightStderr }) });
  const result = execute(w);
  assert.equal(result.json.launched, false);
  assert.equal(result.json.completed, false);
  assert.deepEqual(calls(w.fixture).map(c => c.args[0]), ["sandbox"]);
  assert.match(result.json.reason, /^Codex permission preflight cannot verify required Git capability\. .* No model launched\. /);
  assert.ok(result.json.reason.length <= 2048);
  return result.json.reason;
}

test("a preflight refusal names the grant and the denied gitdir path from Codex's stderr", () => {
  const w = grantFixture("policy-profile");
  const denied = `EPERM: operation not permitted, open '${runGitDir(w)}/x'`;
  const reason = refusal(w, `${denied}\n`);
  assert.ok(reason.endsWith(`No model launched. Gitdir grant: policy-profile on ${grantPaths(w).join(", ")}. Codex output: ${denied}`), reason);
});

test("a preflight refusal states the sandbox exit status and a bounded tail of its stdout", () => {
  const w = grantFixture("policy-profile");
  assert.match(refusal(w), /before retrying\. Preflight exit: code 1\. No model launched\. /);
  setMode(w, { preflightFailure: true, preflightStdout: "bwrap: setting up uid map: Permission denied\n".repeat(40) });
  const reason = execute(w).json.reason;
  assert.match(reason, /Gitdir grant: policy-profile on .*\. Preflight stdout: .*uid map: Permission denied$/);
  const tail = reason.slice(reason.indexOf(" Preflight stdout: ") + " Preflight stdout: ".length);
  assert.ok(Buffer.byteLength(tail) <= 512 && reason.length <= 2048, reason.length);
});

test("a refusal without a grant states why and names codex.permissions, with no empty output label", () => {
  const cases = [
    ["no permissions profile name", () => grantFixture()],
    ["builtin name", () => { const w = grantFixture(); writeConfig(homeConfig(w), 'default_permissions = ":workspace"\n'); return w; }],
    ["invalid name", () => { const w = grantFixture(); writeConfig(homeConfig(w), 'default_permissions = "dotted.name"\n'); return w; }],
    ["no gitdir", () => grantFixture("policy-profile", { git: false })],
    ["gitdir is the common dir", () => grantFixture("policy-profile", { git: "plain" })],
  ];
  for (const [why, make] of cases) {
    const reason = refusal(make());
    assert.ok(reason.endsWith(`No model launched. No gitdir grant (${why}); set codex.permissions to a custom profile name.`), reason);
  }
});

test("the stderr tail keeps the last 512 bytes, without control characters", () => {
  const w = grantFixture();
  const noise = "zażółć\x00\x07\x1b[31m​ \t".repeat(600);
  const reason = refusal(w, `${noise}\r\nlast line ends here\n`);
  const tail = reason.slice(reason.indexOf(" Codex output: ") + " Codex output: ".length);
  assert.ok(tail.length > 0 && Buffer.byteLength(tail) <= 512, `${Buffer.byteLength(tail)} bytes`);
  assert.doesNotMatch(tail, /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}�]|\s{2}/u);
  assert.ok(tail.endsWith("last line ends here"), tail);
  assert.match(tail, /zażółć/);
});

test("an archive action matches its descriptor with or without permissions and refuses a changed name", () => {
  for (const explicit of [true, false]) {
    const w = archiveFixture("10x");
    assert.equal(Object.hasOwn(w.action, "permissions"), false);
    assert.equal(execute(w, { ...w.action, permissions: "other" }).json.launched, false);
    const action = explicit ? { ...w.action, permissions: null } : w.action;
    const moved = path.join(w.project.root, action.archivePath);
    fs.mkdirSync(path.dirname(moved), { recursive: true });
    setMode(w, { moveFrom: w.project.changeDir, moveTo: moved });
    const result = execute(w, action);
    assert.equal(result.json.completed, true, result.stdout);
  }
});
