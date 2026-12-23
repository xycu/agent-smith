import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CAPTURE_ENV } from "../scripts/claude-capture-data.mjs";
import { CODEX_USAGE_FLOOR } from "../scripts/codex-usage.mjs";
import { git, gitEnv, run } from "./helpers.mjs";
import { chainFixture } from "./chains.mjs";

export const undefinedProfile = name => `Error: default_permissions refers to undefined profile \`${name}\``;
export const CLAUDE_WARNING = /Warning: .*Claude sandbox write.list/;
export const CODEX_WARNING = /Warning: Codex could not resolve its default_permissions profile/;
export const permissionStderr = stderr => stderr.replace(/^Warning: Usage capture preflight\.[^\n]*\n/gm, "");

export function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

export function launch(project, env, flags = []) {
  return run(project, ["init", project.id, "--chain", project.chain ?? "10x", "--goal", "fix typo", ...flags], { env });
}

export function assertRun(result) {
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(JSON.parse(result.stdout).action, "run");
  return result.json;
}

export function codex(project) {
  const home = path.join(project.base, "codex-home");
  const log = path.join(home, "calls.jsonl");
  const versionLog = path.join(home, "version-calls.jsonl");
  const mode = write(path.join(home, "mode.json"), "{}");
  const executable = write(path.join(project.base, "init-bin", "codex"), `#!${process.execPath}
const fs = require("node:fs");
const path = require("node:path");
const home = process.env.CODEX_HOME;
const args = process.argv.slice(2);
const config = JSON.parse(fs.readFileSync(path.join(home, "mode.json"), "utf8"));
const scrubbed = !Object.keys(process.env).some(name => /^(GH|GITHUB)_([A-Z0-9]+_)*TOKEN$/i.test(name));
const version = args[0] === "--version";
fs.appendFileSync(path.join(home, version ? "version-calls.jsonl" : "calls.jsonl"), JSON.stringify({
  args, cwd: process.cwd(), scrubbed, keep: process.env.CODEX_TEST_KEEP,
}) + "\\n");
if (version) {
  console.log("codex-cli ${CODEX_USAGE_FLOOR}");
} else {
  const message = args.includes("permissions={}") ? config.retry : config.message;
  if (config.timeout) {
    if (message) process.stderr.write(message + "\\n");
    setInterval(() => {}, 1000);
  } else {
    if (message) process.stderr.write(message + "\\n");
    process.exitCode = config.status ?? (message ? 1 : 0);
  }
}
`);
  fs.chmodSync(executable, 0o755);
  const calls = file => fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split("\n").map(JSON.parse) : [];
  return {
    env: {
      ...gitEnv(project),
      PATH: path.dirname(executable) + path.delimiter + process.env.PATH,
      CODEX_HOME: home,
      CLAUDE_CONFIG_DIR: path.join(project.base, "claude-user"),
      [CAPTURE_ENV]: "",
      GH_TOKEN: "fixture-token",
      GITHUB_ENTERPRISE_TOKEN: "fixture-token",
      CODEX_TEST_KEEP: "retained",
    },
    setMode(value) { fs.writeFileSync(mode, JSON.stringify(value)); },
    calls() { return calls(log); },
    versionCalls() { return calls(versionLog); },
  };
}

export function linkedProject(chain = "10x", separateGitDir = false) {
  const make = chainFixture(chain).makeProject;
  const main = make();
  const common = separateGitDir ? path.join(main.base, 'shared "Git" directory') : path.join(main.base, ".git");
  git(main, ["init", "-q", ...(separateGitDir ? ["--separate-git-dir", common] : [])]);
  git(main, ["add", "--", "context", ...(chain === "openspec" ? ["openspec"] : [])]);
  git(main, ["commit", "-m", "chore: seed init fixture"]);
  const root = path.join(main.base, "work tree");
  git(main, ["worktree", "add", "-b", "init-fixture", root]);
  const changeDir = path.join(root, path.relative(main.root, main.changeDir));
  const worktree = { ...main, chain, root, changeDir, agentDir: path.join(changeDir, "agent-smith") };
  return { main, worktree, common: fs.realpathSync(common) };
}

export function allow(file, ...entries) {
  return write(file, JSON.stringify({ sandbox: { filesystem: { allowWrite: entries } } }));
}
