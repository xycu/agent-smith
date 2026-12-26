import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  cleanupAll, gitEnv, gitAvailable, writeMetaFile, writeOverride, writeResult, seedRun, entry,
} from "../../../shared/test/helpers.mjs";
import { makeProject } from "./fixture.mjs";
import {
  undefinedProfile, CLAUDE_WARNING, CODEX_WARNING, permissionStderr, write, launch, assertRun, codex,
  linkedProject, allow,
} from "../../../shared/test/init-permissions-cases.mjs";

after(cleanupAll);

const MISSING_TABLE = 'Error: default_permissions requires a `[permissions]` table';

test("passes the selected Codex overlay and scrubbed environment to a model-free run-root probe", () => {
  const profile = 'try "overlay"';
  const project = makeProject({ policy: { codex: { profile } } });
  const fixture = codex(project);
  const config = write(path.join(project.root, ".codex/config.toml"), 'default_permissions = "a-profile"\n');
  const before = fs.readFileSync(config);
  const name = 'custom."quoted"\\name';
  fixture.setMode({ message: undefinedProfile(name) });
  const warning = launch(project, fixture.env, ["--provider-mode", "codex"]);
  const action = assertRun(warning);
  assert.equal(action.provider, "openai");
  assert.equal(action.profile, profile);
  assert.match(warning.stderr, CODEX_WARNING);
  assert.ok(warning.stderr.includes(`active -p overlay ${JSON.stringify(profile)}`));
  assert.ok(warning.stderr.includes(`[permissions.${JSON.stringify(name)}]\nextends = ":workspace"`));
  assert.match(warning.stderr, /trusted \.codex\/config\.toml/);
  assert.doesNotMatch(warning.stderr, /\.filesystem\]/);
  assert.deepEqual(fixture.calls(), [{
    args: ["sandbox", "-p", profile, "--", process.execPath, "-e", ""],
    cwd: project.root,
    scrubbed: true,
    keep: "retained",
  }]);
  assert.deepEqual(fixture.versionCalls(), [{
    args: ["--version"], cwd: project.root, scrubbed: true, keep: "retained",
  }]);
  assert.deepEqual(fs.readFileSync(config), before);
});

test("recovers a missing table's selector once or uses a placeholder", () => {
  for (const retry of [undefinedProfile("from-default"), "Error: unrelated configuration failure"]) {
    const project = makeProject();
    const fixture = codex(project);
    fixture.setMode({ message: MISSING_TABLE, retry });
    const result = launch(project, fixture.env, ["--host", "codex"]);
    assertRun(result);
    assert.match(result.stderr, CODEX_WARNING);
    assert.deepEqual(fixture.calls().map(call => call.args.slice(0, call.args.indexOf("--"))),
      [["sandbox"], ["sandbox", "-c", "permissions={}"]]);
    if (retry.startsWith("Error: default_permissions")) {
      assert.match(result.stderr, /\[permissions\."from-default"\]/);
    } else {
      assert.match(result.stderr, /Replace "<default_permissions>" with the selected default_permissions value/);
      assert.match(result.stderr, /\[permissions\."<default_permissions>"\]/);
      assert.doesNotMatch(result.stderr, /unrelated/);
    }
  }
});

test("fails advisory profile detection conservatively on unrelated, oversized and timed-out starts", () => {
  const diagnostic = undefinedProfile("ignored");
  const cases = [
    {},
    { message: diagnostic, status: 0 },
    { message: "Error: sandbox startup rejected" },
    { message: "Error: permissions profile `valid` extends undefined profile `base`" },
    { message: "Error: failed parsing config\n" + diagnostic },
    { message: diagnostic + "\n" + "x".repeat(32 * 1024) },
    { message: diagnostic, timeout: true },
  ];
  for (const mode of cases) {
    const project = makeProject();
    const fixture = codex(project);
    fixture.setMode(mode);
    const result = launch(project, fixture.env, ["--provider-mode=codex"]);
    assertRun(result);
    assert.equal(result.stderr, "", JSON.stringify(mode).slice(0, 100));
    assert.equal(fixture.calls().length, 1);
  }
  const project = makeProject();
  const missing = launch(project, { ...gitEnv(project), PATH: path.join(project.base, "missing") }, ["--host", "codex"]);
  assertRun(missing);
  assert.equal(permissionStderr(missing.stderr), "");
});

test("substitutes unsafe text in a recognized profile diagnostic", () => {
  const project = makeProject();
  const fixture = codex(project);
  fixture.setMode({ message: undefinedProfile("bad\x1bname") });
  const result = launch(project, fixture.env, ["--host", "codex"]);
  assertRun(result);
  assert.match(result.stderr, /\[permissions\."<default_permissions>"\]/);
  assert.doesNotMatch(result.stderr, /\x1b|bad/);
});

const STALE_WARNING = /^Warning: .* grants write on (\d+) run worktree gitdir\(s\) that no longer exist\. Per-run grants make these lines unnecessary; they can be deleted by hand\.$/m;

function staleConfig(common, extra = "") {
  const worktrees = path.join(common, "worktrees");
  fs.mkdirSync(path.join(worktrees, "orchestrate-live"), { recursive: true });
  return [
    'default_permissions = "orchestrate"',
    "[permissions.orchestrate.filesystem]",
    `${JSON.stringify(path.join(worktrees, "orchestrate-gone"))} = "write"`,
    extra,
    `${JSON.stringify(path.join(worktrees, "orchestrate-live"))} = "write"`,
    `${JSON.stringify(path.join(worktrees, "other-gone"))} = "write"`,
    `${JSON.stringify(path.join(path.dirname(common), "elsewhere/.git/worktrees/orchestrate-foreign"))} = "write"`,
    '[permissions."quoted".filesystem] # comment',
    `${JSON.stringify(path.join(worktrees, "agent-smith-quoted"))} = "write"`,
    `${JSON.stringify(path.join(worktrees, "orchestrate-read"))} = "read"`,
    "[profiles.other]",
    `${JSON.stringify(path.join(worktrees, "orchestrate-outside"))} = "write"`,
  ].join("\n");
}

test("lists stale run worktree grants, those of version 1 included, of this repository read-only and only for an OpenAI step", { skip: !gitAvailable() }, () => {
  const { worktree, common } = linkedProject();
  const fixture = codex(worktree);
  const config = write(path.join(fixture.env.CODEX_HOME, "config.toml"), staleConfig(common));
  const before = fs.readFileSync(config);
  // The fake Codex logs its own calls there; anything else new would be a write by the scan.
  const files = () => fs.readdirSync(fixture.env.CODEX_HOME).filter(name => !name.endsWith("calls.jsonl")).sort();
  const listing = files();
  const result = launch(worktree, fixture.env, ["--host", "codex"]);
  assertRun(result);
  const stderr = permissionStderr(result.stderr);
  assert.equal(STALE_WARNING.exec(stderr)?.[1], "2", stderr);
  const listed = path.join(common, "worktrees");
  assert.ok(stderr.includes(`${JSON.stringify(path.join(listed, "orchestrate-gone"))} = "write"`));
  assert.ok(stderr.includes(`${JSON.stringify(path.join(listed, "agent-smith-quoted"))} = "write"`));
  for (const name of ["orchestrate-live", "other-gone", "orchestrate-foreign", "orchestrate-read", "orchestrate-outside"]) {
    assert.ok(!stderr.includes(name), name);
  }
  assert.deepEqual(fs.readFileSync(config), before, "the scan writes nothing");
  assert.deepEqual(files(), listing);

  // A Claude-only run never scans.
  const other = linkedProject();
  const claudeFixture = codex(other.worktree);
  write(path.join(claudeFixture.env.CODEX_HOME, "config.toml"), staleConfig(other.common));
  const claude = launch(other.worktree, claudeFixture.env, ["--host", "claude"]);
  assert.equal(assertRun(claude).provider, "claude");
  assert.doesNotMatch(claude.stderr, STALE_WARNING);
});

test("the stale listing is bounded and silent for an oversized, unreadable, FIFO or directory config", { skip: (!gitAvailable() || process.platform === "win32") && "no FIFOs" }, () => {
  // One fresh linked project per case: a repeated init replays neutrally only up to its cap.
  const scan = (setup) => {
    const { worktree, common } = linkedProject();
    const fixture = codex(worktree);
    const config = path.join(fixture.env.CODEX_HOME, "config.toml");
    setup({ worktree, common, config });
    const begin = Date.now();
    const result = launch(worktree, fixture.env, ["--host", "codex"]);
    assertRun(result);
    assert.ok(Date.now() - begin < 10000, "never hangs");
    return permissionStderr(result.stderr);
  };
  const bounded = scan(({ common, config }) => {
    const many = Array.from({ length: 25 }, (_, i) => `${JSON.stringify(path.join(common, "worktrees", `orchestrate-old-${i}`))} = "write"`);
    write(config, staleConfig(common, many.join("\n")));
  });
  assert.equal(STALE_WARNING.exec(bounded)?.[1], "27");
  assert.equal(bounded.split("\n").filter(line => line.endsWith('= "write"')).length, 20);
  assert.match(bounded, /^\.\.\. and 7 more$/m);

  // A symlinked user config is followed, as the runner follows it.
  assert.match(scan(({ worktree, common, config }) => {
    fs.symlinkSync(write(path.join(worktree.base, "dotfiles/codex.toml"), staleConfig(common)), config);
  }), STALE_WARNING);

  const cases = [
    ({ common, config }) => write(config, staleConfig(common, "#".repeat(1024 * 1024))),
    ({ common, config }) => { write(config, staleConfig(common)); fs.chmodSync(config, 0); },
    ({ config }) => assert.equal(spawnSync("mkfifo", [config]).status, 0),
    ({ worktree, config }) => {
      const fifo = path.join(worktree.base, "codex.fifo");
      assert.equal(spawnSync("mkfifo", [fifo]).status, 0);
      fs.symlinkSync(fifo, config);
    },
    ({ config }) => fs.mkdirSync(config),
  ];
  for (const setup of cases) assert.equal(scan(setup), "", setup.toString());
});

test("checks Claude's explicit user, project and local write entries with each scope's path anchor", { skip: !gitAvailable() }, () => {
  const cases = [
    ["project", ({ common }) => [common + path.sep]],
    ["project", () => ["../.git/**/"]],
    ["mainLocal", () => ["../.git"]],
    ["worktreeLocal", () => ["../.git"]],
    ["user", () => ["../.git"]],
    ["user", () => ["~/.git"]],
    ["project", () => [".."]],
    ["project", ({ main }) => {
      const alias = path.join(main.root, "git alias");
      fs.symlinkSync(".git", alias, "dir");
      return [alias];
    }],
    ["project", ({ common }) => ["//" + common.slice(1)]],
  ];
  for (const [scope, entries] of cases) {
    const linked = linkedProject();
    const { main, worktree } = linked;
    const fixture = codex(worktree);
    const file = allow({
      project: path.join(worktree.root, ".claude/settings.json"),
      worktreeLocal: path.join(worktree.root, ".claude/settings.local.json"),
      mainLocal: path.join(main.root, ".claude/settings.local.json"),
      user: path.join(fixture.env.CLAUDE_CONFIG_DIR, "settings.json"),
    }[scope], ...entries(linked));
    const before = fs.readFileSync(file);
    fixture.setMode({ message: undefinedProfile("must-not-probe") });
    const result = launch(worktree, fixture.env);
    assert.equal(assertRun(result).provider, "claude");
    assert.equal(permissionStderr(result.stderr), "", `${scope}: ${before}`);
    assert.deepEqual(fixture.calls(), []);
    assert.deepEqual(fs.readFileSync(file), before);
  }
});

test("Claude reports a clear missing entry only for resolved and uncovered lists", { skip: !gitAvailable() }, () => {
  for (const settings of ["sibling", "wildcard", "invalid"]) {
    const { main, worktree, common } = linkedProject();
    const fixture = codex(worktree);
    const file = path.join(worktree.root, ".claude/settings.json");
    const sibling = common + "-backup";
    fs.mkdirSync(sibling);
    if (settings === "invalid") write(file, "{");
    else allow(file, settings === "sibling" ? sibling : common + "*");
    const result = launch(worktree, fixture.env);
    assertRun(result);
    assert.match(result.stderr, CLAUDE_WARNING);
    if (settings === "sibling") assert.match(result.stderr, /have no explicit entry/);
    else {
      assert.match(result.stderr, /Could not verify an explicit/);
      assert.doesNotMatch(result.stderr, /have no explicit entry/);
    }
    const mainResult = launch(main, fixture.env);
    assertRun(mainResult);
    assert.equal(permissionStderr(mainResult.stderr), "");
  }
});

test("invalid init never probes and a Codex-only run omits the Claude advisory", { skip: !gitAvailable() }, () => {
  const { worktree } = linkedProject();
  const fixture = codex(worktree);
  fixture.setMode({ message: undefinedProfile("custom") });
  const invalid = launch(worktree, fixture.env, ["--host", "codex", "--unknown"]);
  assert.equal(invalid.status, 1);
  assert.equal(JSON.parse(invalid.stdout).action, "halt");
  assert.equal(invalid.stderr, "");
  assert.deepEqual(fixture.calls(), []);
  assert.deepEqual(fixture.versionCalls(), []);
  assert.equal(fs.existsSync(worktree.agentDir), false);

  const valid = launch(worktree, fixture.env, ["--host", "codex"]);
  assert.equal(assertRun(valid).provider, "openai");
  assert.match(valid.stderr, CODEX_WARNING);
  assert.doesNotMatch(valid.stderr, CLAUDE_WARNING);
});

test("legacy ladder arrays include both advisory providers", { skip: !gitAvailable() }, () => {
  const { worktree } = linkedProject();
  const { ladder } = JSON.parse(fs.readFileSync(new URL("../../../shared/policy.json", import.meta.url), "utf8"));
  ladder.at(-1).provider = "openai";
  writeOverride(worktree, { ladder });
  writeMetaFile(worktree, { host: "claude" });
  const fixture = codex(worktree);
  fixture.setMode({ message: undefinedProfile("custom") });
  const result = launch(worktree, fixture.env);
  const action = assertRun(result);
  assert.equal(action.providerMode, "legacy");
  assert.deepEqual(action.providersByStep.plan, ["claude", "openai"]);
  assert.match(result.stderr, CODEX_WARNING);
  assert.match(result.stderr, CLAUDE_WARNING);
  assert.equal(fixture.calls().length, 1);
});

test("neutral init uses the exact OpenAI overlay even if its legacy provider is no longer assigned", () => {
  for (const profile of [null, "retained-overlay"]) {
    const project = makeProject({ policy: { codex: { profile: "edited-overlay" } } });
    seedRun(project, [entry(1, "plan", {
      provider: "openai", profile, model: "retained-model", effort: "high", result: undefined, pendingPrompt: "retained prompt",
    })], { providerMode: undefined });
    writeResult(project, { status: "orchestrator-error", note: "no child started" });
    const fixture = codex(project);
    fixture.setMode({ message: undefinedProfile("custom") });
    const result = launch(project, fixture.env);
    const action = assertRun(result);
    assert.equal(action.providerMode, "legacy");
    assert.equal(action.provider, "openai");
    assert.equal(action.profile, profile);
    assert.match(result.stderr, CODEX_WARNING);
    assert.deepEqual(fixture.calls().map(call => call.args.slice(0, call.args.indexOf("--"))),
      [profile === null ? ["sandbox"] : ["sandbox", "-p", profile]]);
  }

  const project = makeProject({ policy: { codex: { profile: "original" } } });
  const fixture = codex(project);
  const initial = assertRun(launch(project, fixture.env, ["--host", "codex"]));
  writeOverride(project, { codex: { profile: "edited" } });
  writeResult(project, { status: "orchestrator-error", note: "no child started" });
  assert.deepEqual(assertRun(launch(project, fixture.env)), { ...initial, neutralRetry: { count: 1, cap: 2 } });
  assert.deepEqual(fixture.calls().map(call => call.args.slice(0, call.args.indexOf("--"))),
    [["sandbox", "-p", "original"], ["sandbox", "-p", "original"]]);
});
