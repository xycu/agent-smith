import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { isEntryPoint } from "../shared/scripts/pr-common.mjs";
import { liveRunDirectory, runLockPath } from "../shared/scripts/run-lock.mjs";
import { copyFixture, fixtureId, fixtureRunRoot, seedFixture } from "./live-kpi-fixture.mjs";
import { HOST_EFFORTS, HOST_MODELS, buildRecord, recordBytes, recordDetails, routerEvidenceReady, sessionNotes, summaryMarkdown } from "./live-kpi.mjs";
import { collectFiles, encryptBundle, publicKeyProblem, redact } from "./live-kpi-diagnostics.mjs";

const repository = path.resolve(import.meta.dirname, "..");
const skills = ["10x-plan", "10x-plan-review", "10x-goal-implement", "10x-impl-review"];
const versions = { claude: "2.1.311", codex: "0.172.0", openspec: "2.0.0" };
const configs = ["10x", "openspec"].flatMap(chain => ["claude", "codex", "split"].map(providerMode => ({ chain, providerMode })));

const chainChoices = ["both", "10x", "openspec"];
const modeChoices = ["cadence", "all", "claude", "codex", "split"];

// The chain and provider-mode filters narrow a dispatched matrix; schedules keep both defaults.
// Without codexEnabled only the claude mode runs, and asking for an OpenAI-routed mode fails (ADR-025 Amendment 6).
export function configsFor(cadence, chain = "both", providerMode = "cadence", codexEnabled = true) {
  if (!["weekly", "monthly"].includes(cadence)) throw new Error("invalid cadence");
  if (!chainChoices.includes(chain) || !modeChoices.includes(providerMode)) throw new Error("invalid filter");
  if (!codexEnabled && ["codex", "split"].includes(providerMode)) {
    throw new Error("the codex and split modes are parked: set the repository variable KPI_CODEX_ENABLED to true (issue #314)");
  }
  const mode = providerMode === "cadence" ? (cadence === "weekly" ? "claude" : "all") : providerMode;
  return configs.filter(c => (chain === "both" || c.chain === chain) && (mode === "all" || c.providerMode === mode)
    && (codexEnabled || c.providerMode === "claude"));
}

export function selectCadence(event, schedule, dispatch) {
  if (event === "workflow_dispatch" && ["weekly", "monthly"].includes(dispatch)) return dispatch;
  if (event === "schedule" && schedule === "17 4 * * 1") return "weekly";
  if (event === "schedule" && schedule === "43 5 1 * *") return "monthly";
  throw new Error("unsupported live KPI trigger");
}

export function selectFilters(event, chain, providerMode) {
  if (event === "schedule") return { chain: "both", providerMode: "cadence" };
  if (event === "workflow_dispatch" && chainChoices.includes(chain) && modeChoices.includes(providerMode)) return { chain, providerMode };
  throw new Error("unsupported live KPI filter");
}

// Every command of a measurement, with output tails and caught errors, for the encrypted diagnostics bundle only.
let trace = null;
const tail = text => typeof text === "string" && text.length > 16384 ? "…" + text.slice(-16384) : text ?? null;
const note = (where, error) => trace?.push({ where, error: String(error?.stack ?? error) });

function command(executable, args, cwd, env, timeout = 60000) {
  const start = performance.now();
  const result = spawnSync(executable, args, { cwd, env, timeout, killSignal: "SIGKILL", encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"], maxBuffer: 8 * 1024 * 1024 });
  trace?.push({ executable, args, cwd, status: result.status, signal: result.signal, ms: Math.round(performance.now() - start),
    error: result.error ? String(result.error) : null, stdout: tail(result.stdout), stderr: tail(result.stderr) });
  if (result.error || result.status !== 0) throw new Error("fixture command failed");
  return result.stdout;
}

function localEnv(home) {
  return {
    HOME: home, PATH: process.env.PATH, TMPDIR: os.tmpdir(), LANG: "C.UTF-8",
    XDG_CONFIG_HOME: path.join(home, ".config"), XDG_CACHE_HOME: path.join(home, ".cache"),
    XDG_DATA_HOME: path.join(home, ".local/share"), CODEX_HOME: path.join(home, ".codex"),
    CLAUDE_CONFIG_DIR: path.join(home, ".claude"), GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: os.devNull,
    GIT_TERMINAL_PROMPT: "0", GIT_ALLOW_PROTOCOL: "file", CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: "2",
    OPENSPEC_TELEMETRY: "0", DO_NOT_TRACK: "1", OPENSPEC_NO_UPDATE_CHECK: "1",
  };
}

function prepareToolkit(chain, routedCodex, source, env, toolkit, toolkitRef) {
  if (chain === "openspec") {
    command("openspec", ["config", "set", "profile", "custom"], source, env);
    command("openspec", ["config", "set", "workflows", '["propose","apply","verify"]'], source, env);
    command("openspec", ["init", "--tools", "claude,codex", "--profile", "custom"], source, env);
    for (const name of ["openspec-propose", "openspec-apply-change", "openspec-verify-change"]) {
      const link = path.join(source, ".claude/skills", name);
      const target = path.join(source, ".agents/skills", name);
      if (path.isAbsolute(fs.readlinkSync(link)) || fs.realpathSync(link) !== target ||
          !fs.lstatSync(path.join(target, "SKILL.md")).isFile()) throw new Error("invalid OpenSpec installation");
    }
    return null;
  }
  if (!/^[0-9a-f]{40}$/.test(toolkitRef) || command("git", ["rev-parse", "HEAD"], toolkit, env).trim() !== toolkitRef) {
    throw new Error("invalid toolkit pin");
  }
  // The toolkit ships a Claude variant under .claude/skills and an agent-neutral one under .ai/skills.
  const variants = [[".claude/skills", ".claude/skills"], ...(routedCodex ? [[".ai/skills", ".agents/skills"]] : [])];
  for (const name of skills) for (const [from, dest] of variants) {
    const sourceSkill = path.join(toolkit, from, name);
    if (fs.realpathSync(sourceSkill) !== sourceSkill || !fs.lstatSync(path.join(sourceSkill, "SKILL.md")).isFile()) {
      throw new Error("invalid private skill");
    }
    fs.cpSync(sourceSkill, path.join(env.HOME, dest, name), { recursive: true, filter: file => {
      const stat = fs.lstatSync(file);
      if (!(stat.isFile() || stat.isDirectory())) throw new Error("invalid toolkit entry");
      return true;
    } });
  }
  return toolkitRef;
}

function configureCodex(source, env) {
  const expected = path.join(source, ".claude/worktrees", `orchestrate-${fixtureId}`);
  fs.mkdirSync(path.join(env.CODEX_HOME, "rules"), { recursive: true });
  fs.writeFileSync(path.join(env.CODEX_HOME, "config.toml"), [
    'approval_policy = "never"', 'default_permissions = "kpi"',
    "[permissions.kpi]", 'extends = ":workspace"',
    ...[source, expected].map(cwd => `[projects.${JSON.stringify(cwd)}]\ntrust_level = "trusted"`), "",
  ].join("\n"));
  fs.copyFileSync(path.join(repository, ".codex/rules/project.rules"), path.join(env.CODEX_HOME, "rules/project.rules"));
}

function signalGroup(pid, signal) {
  try { process.kill(-pid, signal); return true; }
  catch (error) { if (error.code === "ESRCH") return false; throw error; }
}

async function groupHasExited(pid, ms) {
  const end = performance.now() + ms;
  while (signalGroup(pid, 0)) {
    if (performance.now() >= end) return false;
    await sleep(100);
  }
  return true;
}

async function launch(args, cwd, env, scratch, result) {
  const stream = path.join(scratch, "claude.jsonl");
  const stdout = fs.openSync(stream, "wx", 0o600);
  let stderr;
  try {
    stderr = fs.openSync(path.join(scratch, "claude.stderr"), "wx", 0o600);
    const start = performance.now();
    const child = spawn("claude", args, { cwd, env, detached: true, stdio: ["ignore", stdout, stderr] });
    let timedOut = false;
    const deadline = setTimeout(() => {
      timedOut = true;
      if (child.pid) signalGroup(child.pid, "SIGTERM");
    }, 150 * 60000);
    const killDeadline = setTimeout(() => { if (child.pid) signalGroup(child.pid, "SIGKILL"); }, 150 * 60000 + 5000);
    let exit, giveUp;
    try {
      exit = await new Promise((resolve, reject) => {
        child.once("error", reject);
        child.once("exit", resolve);
        giveUp = setTimeout(() => resolve("unsettled"), 150 * 60000 + 10000);
      });
    } finally { clearTimeout(deadline); clearTimeout(killDeadline); clearTimeout(giveUp); }
    result.hostElapsedMs = Math.round(performance.now() - start);
    if (exit === "unsettled") {
      result.failureStage = "unsettled";
      child.unref();
      return;
    }
    result.exitCode = exit;
    result.failureStage = timedOut ? "timeout" : exit === 0 ? null : "host";
    if (!await groupHasExited(child.pid, 3000)) {
      signalGroup(child.pid, "SIGTERM");
      if (!await groupHasExited(child.pid, 2000)) signalGroup(child.pid, "SIGKILL");
      if (!await groupHasExited(child.pid, 5000)) { result.failureStage = "unsettled"; return; }
      result.failureStage ??= "host";
    }
    result.streamFile = stream;
  } finally {
    fs.closeSync(stdout);
    if (stderr !== undefined) fs.closeSync(stderr);
  }
}

function diagnosticsBundle(result, directory, publicKey, identity) {
  const home = path.join(directory, "home");
  const sources = [
    { name: "trace.json", data: JSON.stringify(trace, null, 2) + "\n" },
    { name: "result.json", data: JSON.stringify(result, null, 2) + "\n" },
    { name: "claude.jsonl", path: path.join(directory, "claude.jsonl") },
    { name: "claude.stderr", path: path.join(directory, "claude.stderr") },
    ...(process.env.RUNNER_TEMP ? [{ name: "install.log", path: path.join(process.env.RUNNER_TEMP, "kpi-install.log") }] : []),
    // The token collectors read these session transcripts; debug logs show what the host did between them.
    { name: "claude-home/projects", dir: path.join(home, ".claude/projects") },
    { name: "claude-home/debug", dir: path.join(home, ".claude/debug") },
    { name: "codex-home/sessions", dir: path.join(home, ".codex/sessions") },
    { name: "codex-home/log", dir: path.join(home, ".codex/log") },
    { name: "codex-home/config.toml", path: path.join(home, ".codex/config.toml") },
  ];
  try {
    const root = fixtureRunRoot(directory);
    sources.push({ name: "change", dir: path.dirname(liveRunDirectory(root, fixtureId, result.chain)) });
    const git = args => { try { return command("git", args, root, localEnv(home)); } catch (error) { return `failed: ${error.message}\n`; } };
    sources.push({ name: "git/log.txt", data: git(["log", "--oneline", "--decorate", "-n", "50", "--all"]) },
      { name: "git/status.txt", data: git(["status", "--porcelain=v1", "--branch"]) },
      { name: "git/diff.patch", data: git(["diff", "main...HEAD"]) });
  } catch (error) { note("diagnostics worktree", error); }
  const files = redact(collectFiles(sources), [process.env.ANTHROPIC_API_KEY, process.env.CODEX_API_KEY]);
  return { count: files.size, text: encryptBundle(files, publicKey, identity) };
}

export async function measure({ chain, providerMode, runId, runAttempt, sourceCommit, directory, output, toolkit, toolkitRef, setupOK,
  dryRun = false, hostModel = null, hostEffort = null, diagnosticsKey = process.env.KPI_DIAGNOSTICS_PUBLIC_KEY, diagnosticsOutput }) {
  if (!configs.some(c => c.chain === chain && c.providerMode === providerMode)) throw new Error("invalid configuration");
  trace = [];
  const result = { chain, providerMode, runId, runAttempt, sourceCommit, versions: { claude: null, codex: null, openspec: null },
    toolkitCommit: null, runRoot: null, streamFile: null, status: null, hostElapsedMs: null, exitCode: null,
    failureStage: "setup", acceptance: null,
    hostModel: HOST_MODELS.includes(hostModel) ? hostModel : null, hostEffort: HOST_EFFORTS.includes(hostEffort) ? hostEffort : null };
  try {
    if (!setupOK) throw new Error("external setup failed");
    if ((hostModel ?? null) !== result.hostModel || (hostEffort ?? null) !== result.hostEffort) throw new Error("invalid host model or effort");
    trace.push({ where: "start", node: process.version, platform: `${process.platform} ${process.arch}`, dryRun });
    const source = copyFixture(chain, directory);
    const home = path.join(directory, "home");
    fs.mkdirSync(home, { mode: 0o700 });
    const env = localEnv(home);
    const build = path.join(directory, "marketplace");
    command(process.execPath, [path.join(repository, "tools/build-plugins.mjs"), build], repository, env);
    const pluginName = chain + "-orchestrate";
    const plugin = path.join(build, "plugins", pluginName);
    const routedCodex = providerMode !== "claude";
    for (const name of ["claude", ...(routedCodex ? ["codex"] : []), ...(chain === "openspec" ? ["openspec"] : [])]) {
      const version = /^(?:codex-cli )?(\d+\.\d+\.\d+)(?: \(Claude Code\))?$/.exec(command(name, ["--version"], source, env).trim())?.[1];
      if (!version) throw new Error("invalid CLI version");
      result.versions[name] = version;
      if (version !== versions[name]) throw new Error("unexpected CLI version");
    }
    result.toolkitCommit = prepareToolkit(chain, routedCodex, source, env, toolkit, toolkitRef);
    if (routedCodex) {
      configureCodex(source, env);
      // The same native sandbox as run-codex's permission preflight, with no model: a dry run proves it runs a Node command
      // and returns its output. The write is synchronous, as in that preflight (ADR-025 Amendment 5).
      if (command("codex", ["sandbox", "--", process.execPath, "-e", "require('fs').writeSync(1, 'sandbox ok')"], source, env) !== "sandbox ok") {
        throw new Error("codex sandbox returned no command output");
      }
    }
    seedFixture(directory);
    command(process.execPath, ["--test"], source, env);
    result.failureStage = "launch";
    if (!process.env.ANTHROPIC_API_KEY || (routedCodex && !process.env.CODEX_API_KEY)) throw new Error("missing model credentials");
    const prompt = `/${pluginName}:${chain}-orchestrate ${fixtureId} "Collapse repeated dashes in slugify and keep baseline tests green" --rigor lean --provider-mode ${providerMode} --archive false --pr-comment false` +
      (chain === "10x" ? " --chrome false" : "");
    // A dry run proves setup and credentials, then stops before the billed model launch.
    if (dryRun) result.failureStage = "dry-run";
    // --debug takes an optional filter value, so a flag must follow it, never the prompt.
    else await launch(["-p", "--plugin-dir", plugin, "--permission-mode", "auto", "--output-format", "stream-json", "--debug", "--verbose",
      ...(result.hostModel ? ["--model", result.hostModel] : []), ...(result.hostEffort ? ["--effort", result.hostEffort] : []), prompt],
      source, { ...env, ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY, ...(routedCodex ? { CODEX_API_KEY: process.env.CODEX_API_KEY } : {}) }, directory, result);
    if (!dryRun && result.failureStage !== "unsettled") {
      const root = fixtureRunRoot(directory);
      const dir = liveRunDirectory(root, fixtureId, chain);
      if (fs.lstatSync(runLockPath(dir), { throwIfNoEntry: false }) || fs.lstatSync(runLockPath(dir) + ".takeover", { throwIfNoEntry: false })) {
        result.failureStage = "unsettled";
      } else {
        result.runRoot = root;
        try {
          if (!routerEvidenceReady(root, chain)) throw new Error("invalid router input");
          const report = fs.lstatSync(path.join(dir, "report.md"), { throwIfNoEntry: false });
          if (report && !report.isFile()) throw new Error("invalid report");
          const raw = command(process.execPath, [path.join(plugin, "shared/scripts/route.mjs"), "status", fixtureId, "--chain", chain, "--report"], root, env);
          // A non-object sentinel makes unparsable output read as malformed status, not as missing status.
          if (raw) result.status = false;
          result.status = JSON.parse(raw);
          if (result.status.change !== fixtureId) throw new Error("missing status");
        } catch (error) { note("status", error); result.failureStage ??= "status"; }
        try {
          command(process.execPath, ["--test"], root, env, 120000);
          command(process.execPath, [path.join(repository, "fixtures/live-kpi/acceptance.mjs"), root], root, env);
          result.acceptance = "pass";
        } catch (error) { note("acceptance", error); result.acceptance = "fail"; result.failureStage ??= "acceptance"; }
      }
    }
  } catch (error) { note(result.failureStage ?? "status", error); result.failureStage ??= "status"; }
  const record = buildRecord(result);
  const target = output ?? path.join(fs.mkdtempSync(path.join(fs.realpathSync(process.env.RUNNER_TEMP), "kpi-artifact-")), "record.json");
  fs.writeFileSync(target, recordBytes(record), { flag: "wx", mode: 0o600 });
  if (!output) fs.appendFileSync(process.env.GITHUB_OUTPUT, `record=${target}\n`);
  // A diagnostics problem never changes the record or the measurement's outcome.
  let diagnostics = "not configured (set the KPI_DIAGNOSTICS_PUBLIC_KEY variable)";
  if (diagnosticsKey && (diagnosticsOutput || !output)) {
    const problem = publicKeyProblem(diagnosticsKey);
    if (problem) diagnostics = `skipped: KPI_DIAGNOSTICS_PUBLIC_KEY ${problem}`;
    else {
      try {
        const bundle = diagnosticsBundle(result, directory, diagnosticsKey, { chain, providerMode, runId, runAttempt, sourceCommit });
        const file = diagnosticsOutput ?? path.join(fs.mkdtempSync(path.join(fs.realpathSync(process.env.RUNNER_TEMP), "kpi-diagnostics-")), "diagnostics.json");
        fs.writeFileSync(file, bundle.text, { flag: "wx", mode: 0o600 });
        if (!diagnosticsOutput) fs.appendFileSync(process.env.GITHUB_OUTPUT, `diagnostics=${file}\n`);
        diagnostics = `encrypted bundle of ${bundle.count} files uploaded as the kpi-diag artifact`;
      } catch { diagnostics = "failed while building the bundle"; }
    }
  }
  trace = null;
  if (!output && process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summaryMarkdown(`Live KPI: ${chain} / ${providerMode}`, [{ chain, providerMode, record }], sessionNotes(result.streamFile))
      + recordDetails(record) + `Diagnostics: ${diagnostics}\n\n`);
  }
  if (dryRun) return result.failureStage === "dry-run";
  return result.failureStage === null && record.router.action === "done" && result.acceptance === "pass" &&
    record.evidence.meta === "ok" && record.evidence.log === "ok" && record.evidence.status === "ok";
}

if (isEntryPoint(import.meta.url)) {
  try {
    if (process.argv[2] === "select") {
      const cadence = selectCadence(process.env.GITHUB_EVENT_NAME, process.env.KPI_SCHEDULE, process.env.KPI_DISPATCH);
      const { chain, providerMode } = selectFilters(process.env.GITHUB_EVENT_NAME, process.env.KPI_DISPATCH_CHAIN, process.env.KPI_DISPATCH_MODE);
      const include = configsFor(cadence, chain, providerMode, process.env.KPI_CODEX_ENABLED === "true");
      if (!include.length) throw new Error("empty matrix");
      fs.appendFileSync(process.env.GITHUB_OUTPUT,
        `cadence=${cadence}\nchain=${chain}\nproviderMode=${providerMode}\nmatrix=${JSON.stringify({ include })}\n`);
    } else if (process.argv[2] === "measure") {
      const dir = fs.realpathSync(process.env.RUNNER_TEMP);
      const success = await measure({ chain: process.env.KPI_CHAIN, providerMode: process.env.KPI_MODE,
        runId: process.env.GITHUB_RUN_ID, runAttempt: process.env.GITHUB_RUN_ATTEMPT, sourceCommit: process.env.GITHUB_SHA,
        directory: fs.mkdtempSync(path.join(dir, "kpi-fixture-")),
        toolkit: path.join(path.dirname(repository), "toolkit"), toolkitRef: process.env.KPI_TOOLKIT_REF,
        setupOK: process.env.KPI_SETUP_OK === "true", dryRun: process.env.KPI_DRY_RUN === "true",
        // "default" and an empty value keep the CLI default.
        hostModel: [undefined, "", "default"].includes(process.env.KPI_HOST_MODEL) ? null : process.env.KPI_HOST_MODEL,
        hostEffort: [undefined, "", "default"].includes(process.env.KPI_HOST_EFFORT) ? null : process.env.KPI_HOST_EFFORT });
      if (!success) process.exitCode = 1;
    } else throw new Error("invalid command");
  } catch { console.error("KPI measurement failed."); process.exitCode = 1; }
}
