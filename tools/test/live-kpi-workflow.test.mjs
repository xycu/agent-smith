import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import test from "node:test";
import { removeTree } from "../../shared/scripts/remove-tree.mjs";
import { configsFor, measure, selectCadence, selectFilters } from "../live-kpi-run.mjs";
import { decryptBundle } from "../live-kpi-diagnostics.mjs";
import { generateKeyPairSync } from "node:crypto";
import { validateRecord } from "../live-kpi.mjs";
import { check } from "../workflow-pins.mjs";

const plugin = path.resolve(import.meta.dirname, "../..");
const workflow = fs.readFileSync(path.join(plugin, ".github/workflows/live-kpi.yml"), "utf8");
const tools = ["10x-plan", "10x-plan-review", "10x-goal-implement", "10x-impl-review"];

test("explicit enablement gates every job, and only the default branch writes history", () => {
  const on = workflow.split("\non:")[1].split("\npermissions:")[0];
  assert.deepEqual([...on.matchAll(/^  ([\w_-]+):/gm)].map(m => m[1]), ["schedule", "workflow_dispatch"]);
  assert.deepEqual([...on.matchAll(/cron: '([^']+)'/g)].map(m => selectCadence("schedule", m[1])), ["weekly", "monthly"]);
  assert.match(on, /type: choice\n\s+required: true\n\s+default: weekly\n\s+options: \[weekly, monthly\]/);
  const expected = ["10x-claude", "10x-codex", "10x-split", "openspec-claude", "openspec-codex", "openspec-split"];
  for (const [cadence, batch] of [["weekly", [expected[0], expected[3]]], ["monthly", expected]]) {
    assert.equal(selectCadence("workflow_dispatch", null, cadence), cadence);
    assert.deepEqual(configsFor(cadence).map(c => c.chain + "-" + c.providerMode), batch);
  }
  assert.match(on, /chain:\n[\s\S]*?default: both\n\s+options: \[both, 10x, openspec\]/);
  assert.match(on, /provider_mode:\n[\s\S]*?default: cadence\n\s+options: \[cadence, all, claude, codex, split\]/);
  assert.match(on, /dry_run:\n[\s\S]*?type: boolean\n\s+required: false\n\s+default: false\n/);
  const ids = (...args) => configsFor(...args).map(c => c.chain + "-" + c.providerMode);
  assert.deepEqual(ids("weekly", "both", "cadence"), [expected[0], expected[3]]);
  assert.deepEqual(ids("weekly", "10x", "all"), expected.slice(0, 3));
  assert.deepEqual(ids("monthly", "openspec", "cadence"), expected.slice(3));
  assert.deepEqual(ids("monthly", "both", "split"), [expected[2], expected[5]]);
  assert.deepEqual(ids("weekly", "openspec", "codex"), [expected[4]]);
  assert.throws(() => configsFor("weekly", "both", "openai"));
  assert.throws(() => configsFor("weekly", "both,10x"));
  // Parked Codex (ADR-025 Amendment 6): only the claude mode runs, and asking for an OpenAI-routed mode fails.
  assert.deepEqual(ids("monthly", "both", "cadence", false), [expected[0], expected[3]]);
  assert.deepEqual(ids("weekly", "10x", "all", false), [expected[0]]);
  assert.throws(() => configsFor("weekly", "both", "codex", false), /KPI_CODEX_ENABLED/);
  assert.throws(() => configsFor("monthly", "openspec", "split", false), /KPI_CODEX_ENABLED/);
  assert.match(workflow, /KPI_CODEX_ENABLED: \$\{\{ vars\.KPI_CODEX_ENABLED \}\}/);
  assert.deepEqual(selectFilters("schedule", "", ""), { chain: "both", providerMode: "cadence" });
  assert.deepEqual(selectFilters("workflow_dispatch", "10x", "codex"), { chain: "10x", providerMode: "codex" });
  assert.throws(() => selectFilters("workflow_dispatch", "", "claude"));
  assert.throws(() => selectFilters("push", "both", "cadence"));
  assert.throws(() => selectCadence("push", "", "monthly"));
  assert.throws(() => selectCadence("schedule", "bad", "weekly"));
  const jobs = workflow.split("\njobs:")[1].split(/\n  (?:select|measure|history):\n/).slice(1);
  assert.equal(jobs.length, 3);
  for (const [i, job] of jobs.entries()) {
    const condition = job.match(/^    if: (.*)$/m)[1];
    assert.ok(condition.includes("vars.KPI_RUNS_ENABLED == 'true'"));
    assert.equal(condition.includes("&& github.ref == format('refs/heads/{0}', github.event.repository.default_branch) &&"), i === 2);
    assert.match(job, /^    runs-on: ubuntu-latest$/m);
  }
  const [select, model, history] = jobs;
  assert.match(select, /run: node tools\/live-kpi-run.mjs select/);
  assert.match(model, /matrix: \$\{\{ fromJSON\(needs.select.outputs.matrix\) \}\}/);
  assert.match(model, /timeout-minutes: 180/);
  assert.match(model, /fail-fast: false/);
  assert.deepEqual(check(plugin), []);
  assert.match(workflow, /\npermissions:\n  contents: read/);
  assert.doesNotMatch(select + model, /contents: write/);
  assert.match(history, /needs: \[select, measure\][\s\S]*!cancelled\(\)[\s\S]*contents: write/);
  // A dry run uploads its record for inspection but never appends to kpi-history.
  assert.ok(history.match(/^    if: (.*)$/m)[1].endsWith("&& inputs.dry_run != true }}"));
  assert.match(model, /KPI_DRY_RUN: \$\{\{ inputs.dry_run == true \}\}/);
  assert.doesNotMatch(history, /secrets\.|needs.measure.result == 'success'/);
  const steps = model.split(/^      - /m).slice(1);
  for (const step of steps) {
    if (step.includes("secrets.KPI_10X_TOOLKIT_TOKEN")) assert.match(step, /^name: Check out toolkit main[\s\S]*ref: main[\s\S]*persist-credentials: false/);
    if (/secrets\.(ANTHROPIC_API_KEY|OPENAI_API_KEY)/.test(step)) assert.match(step, /^name: Measure fixture and extract record/);
  }
  assert.match(model, /matrix.providerMode != 'claude' && secrets.OPENAI_API_KEY/);
  assert.doesNotMatch(workflow, /KPI_10X_TOOLKIT_REF/);
  assert.match(model, /id: toolkit\n\s+if: matrix.chain == '10x'\n\s+run: echo "commit=\$\(git -C toolkit rev-parse HEAD\)" >> "\$GITHUB_OUTPUT"/);
  assert.match(model, /KPI_TOOLKIT_REF: \$\{\{ matrix.chain == '10x' && steps.toolkit.outputs.commit \|\| '' \}\}/);
  assert.match(model, /id: measurement\n\s+if: \$\{\{ !cancelled\(\) \}\}\n\s+continue-on-error: true/);
  assert.match(model, /Upload validated KPI[\s\S]*!cancelled\(\) && steps.measurement.outputs.record != ''[\s\S]*uses: actions\/upload-artifact@[\s\S]*path: \$\{\{ steps.measurement.outputs.record \}\}[\s\S]*steps.measurement.outcome != 'success'/);
  // The diagnostics key is a public variable; the bundle step uploads only the encrypted file and never reaches history.
  assert.match(model, /KPI_DIAGNOSTICS_PUBLIC_KEY: \$\{\{ vars.KPI_DIAGNOSTICS_PUBLIC_KEY \}\}\n\s+run: node plugin\/tools\/live-kpi-run.mjs measure/);
  assert.match(model, /Upload encrypted diagnostics\n\s+if: \$\{\{ !cancelled\(\) && steps.measurement.outputs.diagnostics != '' \}\}[\s\S]*name: kpi-diag-\$\{\{ github.run_id \}\}[\s\S]*path: \$\{\{ steps.measurement.outputs.diagnostics \}\}[\s\S]*retention-days: 14/);
  assert.doesNotMatch(workflow, /KPI_DIAGNOSTICS_PRIVATE|secrets.KPI_DIAGNOSTICS/);
  assert.match(history, /actions\/download-artifact@[\s\S]*pattern: kpi-\$\{\{ github.run_id \}\}-\$\{\{ github.run_attempt \}\}-\*[\s\S]*run: node tools\/live-kpi-history.mjs/);
});

function scratch(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kpi-host-test-")));
  t.after(() => removeTree(base));
  return base;
}

// This program is installed only in the disposable PATH. It imitates the outer host's settled router evidence.
function fakeClaude() {
  const fs = require("node:fs");
  const path = require("node:path");
  const assert = require("node:assert/strict");
  const { execFileSync } = require("node:child_process");
  if (process.argv[2] === "--version") {
    assert.equal(process.env.ANTHROPIC_API_KEY, undefined);
    console.log("2.1.311 (Claude Code)");
    return;
  }
  assert.equal(fs.existsSync(path.join(__dirname, "dry-run")), false, "a dry run launched the host");
  const args = process.argv.slice(2);
  assert.equal(args[0], "-p");
  const plugin = args[args.indexOf("--plugin-dir") + 1];
  const chain = fs.existsSync("openspec/config.yaml") ? "openspec" : "10x";
  const name = chain + "-orchestrate";
  assert.equal(path.basename(plugin), name);
  assert.equal(JSON.parse(fs.readFileSync(path.join(plugin, ".claude-plugin/plugin.json"))).name, name);
  assert.deepEqual(fs.readdirSync(path.join(plugin, "skills")), [chain + "-orchestrate"]);
  assert.equal(args[args.indexOf("--permission-mode") + 1], "auto");
  assert.equal(args[args.indexOf("--output-format") + 1], "stream-json");
  assert.ok(args.includes("--verbose"));
  assert.match(args[args.indexOf("--debug") + 1], /^--/);
  const prompt = args.at(-1);
  // Evidence the encrypted diagnostics bundle collects; the key value must be redacted before encryption.
  fs.mkdirSync(path.join(process.env.CLAUDE_CONFIG_DIR, "debug"), { recursive: true });
  fs.writeFileSync(path.join(process.env.CLAUDE_CONFIG_DIR, "debug/session.txt"), "debug line " + process.env.ANTHROPIC_API_KEY);
  assert.ok(prompt.startsWith("/" + name + ":" + chain + "-orchestrate collapse-dashes "));
  if (chain === "openspec") assert.match(prompt, /--rigor lean --provider-mode claude --archive false --pr-comment false$/);
  else assert.match(prompt, /--rigor lean --provider-mode (?:claude|split) --archive false --pr-comment false --chrome false$/);
  const mode = prompt.includes("--provider-mode split") ? "split" : "claude";
  // The split run asks for a Sonnet orchestrator at medium effort; the claude run keeps the CLI default.
  assert.equal(args.includes("--model") && args[args.indexOf("--model") + 1], mode === "split" && "sonnet");
  assert.equal(args.includes("--effort") && args[args.indexOf("--effort") + 1], mode === "split" && "medium");
  assert.equal(process.env.CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH, "2");
  assert.equal(process.env.ANTHROPIC_API_KEY, "fake-claude");
  assert.equal(process.env.CODEX_API_KEY, mode === "split" ? "fake-codex" : undefined);
  for (const name of ["GH_TOKEN", "GITHUB_TOKEN", "GITHUB_ENV", "GITHUB_OUTPUT", "KPI_10X_TOOLKIT_TOKEN", "OPENAI_API_KEY"]) {
    assert.equal(process.env[name], undefined);
  }
  const source = process.cwd(), id = "collapse-dashes";
  const root = path.join(source, ".claude/worktrees/orchestrate-" + id);
  const expected = ["10x-goal-implement", "10x-impl-review", "10x-plan", "10x-plan-review"];
  if (chain === "10x") {
    assert.deepEqual(fs.readdirSync(path.join(process.env.CLAUDE_CONFIG_DIR, "skills")).sort(), expected);
    for (const name of expected) assert.equal(fs.readFileSync(path.join(process.env.CLAUDE_CONFIG_DIR, "skills", name, "SKILL.md"), "utf8"), "private-marker claude");
  }
  if (mode === "split") {
    assert.deepEqual(fs.readdirSync(path.join(process.env.HOME, ".agents/skills")).sort(), expected);
    for (const name of expected) assert.equal(fs.readFileSync(path.join(process.env.HOME, ".agents/skills", name, "SKILL.md"), "utf8"), "private-marker ai");
    const config = fs.readFileSync(path.join(process.env.CODEX_HOME, "config.toml"), "utf8");
    for (const cwd of [source, root]) assert.ok(config.includes("[projects." + JSON.stringify(cwd) + ']\ntrust_level = "trusted"'));
    assert.ok(config.includes('approval_policy = "never"') && config.includes('extends = ":workspace"'));
    assert.ok(fs.existsSync(path.join(process.env.CODEX_HOME, "rules/project.rules")));
  }
  execFileSync("git", ["worktree", "add", "-b", "orchestrate/" + id, root, "main"], { stdio: "ignore" });
  const runDir = path.join(root, chain === "10x" ? "context/changes" : "openspec/changes", id, "orchestrate");
  fs.mkdirSync(runDir);
  const meta = { id, chain, host: "claude", providerMode: mode, rigor: { requested: "lean", level: "lean" },
    outcome: { action: "done" }, goal: "synthetic run" };
  fs.writeFileSync(path.join(runDir, "meta.json"), JSON.stringify(meta));
  fs.writeFileSync(path.join(runDir, "run.jsonl"), JSON.stringify({ n: 1, step: chain === "10x" ? "impl-review" : "os-verify", model: "sonnet", tier: 2,
    provider: "claude", effort: "medium", rigor: "lean", startedAt: 100, finishedAt: 110, ok: true, verified: true,
    result: { status: "done" }, usage: { totalTokens: 14 } }) + "\n");
  if (!fs.existsSync(path.join(__dirname, "omit-change"))) {
    const slug = path.join(root, "slugify.mjs");
    fs.writeFileSync(slug, fs.readFileSync(slug, "utf8").replace('.replace(/\\s+/g, "-");', '.replace(/\\s+/g, "-").replace(/-+/g, "-");'));
  }
  // The fixture tests and the independent behavioral acceptance both import this module after the host exits.
  fs.appendFileSync(path.join(root, "slugify.mjs"), '\nif (["ANTHROPIC_API_KEY","CODEX_API_KEY","KPI_10X_TOOLKIT_TOKEN","GITHUB_ENV","GITHUB_OUTPUT"].some(k => process.env[k])) throw Error("key reached fixture");\n');
  console.log(JSON.stringify({ type: "result", subtype: "success", duration_ms: 17, total_cost_usd: 0.3, permission_denials: [],
    modelUsage: { "claude-sonnet-5-5": { inputTokens: 7, outputTokens: 3, costUSD: 0.3 } } }));
}

test("fake host proves launch flags, scoped keys, worktree status, single artifacts and independent acceptance failure", async t => {
  const base = scratch(t);
  const bin = path.join(base, "bin");
  const toolkit = path.join(base, "toolkit");
  fs.mkdirSync(bin);
  // The real toolkit layout: a Claude variant and an agent-neutral variant of each skill.
  for (const variant of ["claude", "ai"]) for (const name of [...tools, "private-extra"]) {
    const dir = path.join(toolkit, "." + variant, "skills", name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "SKILL.md"), "private-marker " + variant);
  }
  const cleanGit = args => execFileSync("git", args, { cwd: toolkit, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: "1" } });
  cleanGit(["init", "--initial-branch=main", "--template="]);
  cleanGit(["add", "--", ".claude", ".ai"]);
  cleanGit(["-c", "user.name=fixture", "-c", "user.email=test@example.invalid", "commit", "-m", "test: seed skills"]);
  const toolkitRef = cleanGit(["rev-parse", "HEAD"]).trim();
  fs.writeFileSync(path.join(bin, "claude"), `#!${process.execPath}\n(${fakeClaude.toString()})();\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(bin, "openspec"), `#!/bin/sh
set -eu
case "$1" in
  --version) echo 2.0.0 ;;
  config) exit 0 ;;
  init)
    mkdir -p .claude/skills
    for skill in openspec-propose openspec-apply-change openspec-verify-change; do
      mkdir -p ".agents/skills/$skill"
      touch ".agents/skills/$skill/SKILL.md"
      ln -s "../../.agents/skills/$skill" ".claude/skills/$skill"
    done ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });
  // The setup sandbox probe runs its command unless a broken-sandbox marker exists, which makes it exit 0 with no output,
  // as Linux did when it dropped the command's output; neither call sees the key.
  fs.writeFileSync(path.join(bin, "codex"), '#!/bin/sh\ntest -z "$CODEX_API_KEY" || exit 9\nif test "$1" = sandbox; then test -e "$(dirname "$0")/broken-sandbox" && exit 0; shift 2; exec "$@"; fi\n'
    + 'test "$1" = --version && echo "codex-cli 0.172.0"\n', { mode: 0o755 });
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 3072,
    publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
  const env = { PATH: bin + path.delimiter + process.env.PATH, ANTHROPIC_API_KEY: "fake-claude", CODEX_API_KEY: "fake-codex",
    GITHUB_TOKEN: "sentinel", GITHUB_ENV: "sentinel", GITHUB_OUTPUT: "sentinel", KPI_10X_TOOLKIT_TOKEN: "sentinel" };
  const old = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  Object.assign(process.env, env);
  try {
    const runs = [["10x", "split", true], ["openspec", "claude", true], ["10x", "claude", false]];
    for (const [index, [chain, providerMode, expectPass]] of runs.entries()) {
      if (!expectPass) fs.writeFileSync(path.join(bin, "omit-change"), "");
      const directory = fs.mkdtempSync(path.join(base, "scratch-"));
      const dest = fs.mkdtempSync(path.join(base, "artifact-"));
      const output = path.join(dest, "record.json");
      const diagnostics = expectPass ? { diagnosticsKey: publicKey, diagnosticsOutput: path.join(base, chain + "-diagnostics.json") } : {};
      const config = { chain, providerMode, runId: "1", runAttempt: String(index + 1), sourceCommit: "b".repeat(40),
        directory, output, toolkit, toolkitRef, setupOK: true, ...diagnostics,
        ...(providerMode === "split" ? { hostModel: "sonnet", hostEffort: "medium" } : {}) };
      const success = await measure(config);
      assert.deepEqual(fs.readdirSync(dest), ["record.json"]);
      if (expectPass) {
        const text = fs.readFileSync(diagnostics.diagnosticsOutput, "utf8");
        assert.doesNotMatch(text, /private-marker|fake-codex|fake-claude|debug line/);
        const { identity, files } = decryptBundle(text, privateKey);
        assert.deepEqual(identity, { chain, providerMode, runId: "1", runAttempt: config.runAttempt, sourceCommit: "b".repeat(40) });
        assert.equal(files.get("claude-home/debug/session.txt").toString(), "debug line [redacted]");
        const trace = JSON.parse(files.get("trace.json"));
        const router = path.join(directory, "marketplace/plugins", chain + "-orchestrate", "shared/scripts/route.mjs");
        assert.ok(trace.some(entry => entry.args?.[0] === router && entry.args[1] === "status"));
        assert.ok(trace.some(entry => entry.executable === "claude" || entry.executable?.endsWith("/claude") || entry.args?.includes("--version")));
        for (const name of ["result.json", "claude.jsonl", "manifest.json", "git/log.txt", "change/orchestrate/run.jsonl"]) assert.ok(files.has(name), name);
        for (const data of files.values()) assert.doesNotMatch(data.toString("latin1"), /fake-codex|fake-claude/);
      }
      const bytes = fs.readFileSync(output, "utf8");
      const record = validateRecord(JSON.parse(bytes), config);
      assert.equal(success, expectPass, JSON.stringify(record));
      assert.equal(record.router.action, "done");
      assert.equal(record.tokens.total, 14);
      assert.equal(record.acceptance, expectPass ? "pass" : "fail");
      assert.equal(record.failureStage, expectPass ? null : "acceptance");
      assert.equal(record.versions.codex, providerMode === "split" ? "0.172.0" : null);
      assert.ok(record.hostElapsedMs >= 0);
      assert.deepEqual([record.hostModel, record.hostEffort], providerMode === "split" ? ["sonnet", "medium"] : [null, null]);
      assert.deepEqual(record.session.models, [{ model: "claude-sonnet-5-5", tokens: 10, usd: 0.3 }]);
      assert.equal(bytes.includes(toolkitRef), false);
      assert.doesNotMatch(bytes, /private-marker|fake-codex|fake-claude|sentinel/);
    }
    // Stop the build at tracked file discovery, with working credentials and a valid toolkit.
    const failed = { chain: "10x", providerMode: "claude", runId: "5", runAttempt: "1", sourceCommit: "b".repeat(40),
      directory: fs.mkdtempSync(path.join(base, "scratch-")), output: path.join(base, "failed.json"), toolkit, toolkitRef, setupOK: true };
    fs.writeFileSync(path.join(bin, "git"), '#!/bin/sh\necho "$1" > "$(dirname "$0")/failed-command"\nexit 1\n', { mode: 0o755 });
    assert.equal(await measure(failed), false);
    fs.unlinkSync(path.join(bin, "git"));
    assert.equal(fs.readFileSync(path.join(bin, "failed-command"), "utf8").trim(), "ls-files");
    const failure = validateRecord(JSON.parse(fs.readFileSync(failed.output)), failed);
    assert.equal(failure.failureStage, "setup");
    assert.equal(failure.hostElapsedMs, null);
    assert.ok(!fs.existsSync(path.join(failed.directory, "claude.jsonl")));
    // An unknown orchestrator model fails setup before anything is copied or launched.
    const badOutput = path.join(fs.mkdtempSync(path.join(base, "artifact-")), "record.json");
    const bad = { chain: "10x", providerMode: "claude", runId: "3", runAttempt: "1", sourceCommit: "b".repeat(40),
      directory: fs.mkdtempSync(path.join(base, "scratch-")), output: badOutput, toolkit, toolkitRef, setupOK: true, hostModel: "haiku" };
    assert.equal(await measure(bad), false);
    const badRecord = validateRecord(JSON.parse(fs.readFileSync(badOutput, "utf8")), bad);
    assert.deepEqual([badRecord.failureStage, badRecord.hostModel], ["setup", null]);
    // A Codex sandbox that returns no command output fails setup, before any model launch.
    fs.writeFileSync(path.join(bin, "broken-sandbox"), "");
    const boxOutput = path.join(fs.mkdtempSync(path.join(base, "artifact-")), "record.json");
    const box = { chain: "10x", providerMode: "split", runId: "4", runAttempt: "1", sourceCommit: "b".repeat(40),
      directory: fs.mkdtempSync(path.join(base, "scratch-")), output: boxOutput, toolkit, toolkitRef, setupOK: true, dryRun: true };
    assert.equal(await measure(box), false);
    assert.equal(validateRecord(JSON.parse(fs.readFileSync(boxOutput, "utf8")), box).failureStage, "setup");
    fs.unlinkSync(path.join(bin, "broken-sandbox"));
    // A dry run passes setup and the credential check, then stops before the launch; missing keys still fail it.
    fs.writeFileSync(path.join(bin, "dry-run"), "");
    for (const [index, [key, expectPass]] of [["fake-claude", true], ["", false]].entries()) {
      process.env.ANTHROPIC_API_KEY = key;
      const directory = fs.mkdtempSync(path.join(base, "scratch-"));
      const output = path.join(fs.mkdtempSync(path.join(base, "artifact-")), "record.json");
      const config = { chain: "10x", providerMode: "split", runId: "2", runAttempt: String(index + 1), sourceCommit: "b".repeat(40),
        directory, output, toolkit, toolkitRef, setupOK: true, dryRun: true };
      assert.equal(await measure(config), expectPass);
      const record = validateRecord(JSON.parse(fs.readFileSync(output, "utf8")), config);
      assert.equal(record.failureStage, expectPass ? "dry-run" : "launch");
      assert.equal(record.hostElapsedMs, null);
      assert.equal(record.router.action, null);
      assert.equal(record.versions.codex, "0.172.0");
    }
  } finally {
    for (const [key, value] of Object.entries(old)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
});

test("setup failure hands upload exactly one fresh failure record and exits unsuccessfully", t => {
  const base = scratch(t);
  const output = path.join(base, "outputs");
  const summary = path.join(base, "summary.md");
  const r = spawnSync(process.execPath, [path.join(plugin, "tools/live-kpi-run.mjs"), "measure"], {
    encoding: "utf8", cwd: base, env: { PATH: process.env.PATH, RUNNER_TEMP: base, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary,
      KPI_CHAIN: "openspec", KPI_MODE: "claude", GITHUB_RUN_ID: "9", GITHUB_RUN_ATTEMPT: "1", GITHUB_SHA: "d".repeat(40), KPI_SETUP_OK: "false" },
  });
  assert.equal(r.status, 1);
  const file = fs.readFileSync(output, "utf8").trim().match(/^record=(.*)$/)[1];
  assert.ok(file.startsWith(base + path.sep));
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ["record.json"]);
  const record = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(record.failureStage, "setup");
  assert.equal(record.hostElapsedMs, null);
  assert.equal(record.router.action, null);
  const table = fs.readFileSync(summary, "utf8");
  assert.match(table, /^### Live KPI: openspec \/ claude\n\n\| Chain \| Mode \| Orchestrator \| Result \|/);
  assert.match(table, /\n\| openspec \| claude \| default \/ default \| fail \| setup \| — \| — \| — \| 0 \| — \| — \| — \| — \|\n/);
});
