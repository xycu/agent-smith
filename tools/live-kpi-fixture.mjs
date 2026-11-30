import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isEntryPoint } from "../skills/10x-pipeline/scripts/pr-common.mjs";

const templates = path.resolve(import.meta.dirname, "../fixtures/live-kpi");
export const fixtureId = "collapse-dashes";

function scratchRoot(directory) {
  if (!path.isAbsolute(directory) || fs.realpathSync(directory) !== directory || !fs.statSync(directory).isDirectory()) {
    throw new Error("Expected a canonical absolute scratch directory");
  }
  if (process.env.GITHUB_ACTIONS === "true") {
    const temp = fs.realpathSync(process.env.RUNNER_TEMP);
    if (!directory.startsWith(temp + path.sep)) throw new Error("Scratch directory must be under RUNNER_TEMP");
  }
  return directory;
}

function git(cwd, ...args) {
  // A runner may inherit the parent repository's Git index, config, hooks or credentials.
  return execFileSync("git", args, {
    cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30000,
    env: {
      PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: os.devNull,
      GIT_ALLOW_PROTOCOL: "file", GIT_TERMINAL_PROMPT: "0",
    },
  }).trimEnd();
}

export function copyFixture(chain, directory) {
  if (!["10x", "openspec"].includes(chain)) throw new Error("Expected chain 10x or openspec");
  const root = scratchRoot(directory);
  if (fs.readdirSync(root).length) throw new Error("Fixture copy needs an empty scratch directory");
  const source = path.join(root, "source");
  fs.mkdirSync(source);
  // Node 24.22 reports EEXIST for an existing destination directory under errorOnExist, so the
  // filter enforces the real rule: an overlay merges directories but never replaces a file.
  const noCollision = (from, to) => {
    if (!fs.lstatSync(from).isDirectory() && fs.lstatSync(to, { throwIfNoEntry: false })) throw new Error("Fixture overlay collides with an existing file");
    return true;
  };
  for (const part of ["base", chain]) {
    fs.cpSync(path.join(templates, part), source, { recursive: true, force: false, filter: noCollision });
  }
  return source;
}

export function seedFixture(directory) {
  const root = scratchRoot(directory);
  const source = path.join(root, "source");
  const origin = path.join(root, "origin.git");
  if (fs.realpathSync(source) !== source || !fs.statSync(source).isDirectory()
    || fs.lstatSync(path.join(source, ".git"), { throwIfNoEntry: false })
    || fs.lstatSync(origin, { throwIfNoEntry: false })) throw new Error("Fixture seed needs a fresh source and origin");
  git(source, "init", "--initial-branch=main", "--template=");
  // prepare-run appends its worktree exclusion here; empty Git templates omit info/.
  fs.mkdirSync(path.join(source, ".git/info"), { recursive: true });
  git(source, "config", "--local", "user.name", "Live KPI Fixture");
  git(source, "config", "--local", "user.email", "live-kpi@example.invalid");
  git(source, "add", "--", ".");
  git(source, "commit", "-m", "test: seed slug fixture");
  git(root, "clone", "--bare", "--no-local", "--template=", "--", source, origin);
  git(source, "remote", "add", "origin", origin);
  git(source, "fetch", "--no-tags", "origin");
  git(source, "remote", "set-head", "origin", "--auto");
  return source;
}

export function fixtureRunRoot(directory) {
  const source = path.join(scratchRoot(directory), "source");
  const root = path.join(source, ".claude/worktrees", `agent-smith-${fixtureId}`);
  const common = path.join(source, ".git");
  const branch = `refs/heads/agent-smith/${fixtureId}`;
  if (fs.realpathSync(root) !== root || fs.realpathSync(common) !== common) throw new Error("Unsafe fixture worktree path");
  const [top, gitDir, shared] = git(root, "rev-parse", "--path-format=absolute", "--show-toplevel", "--git-dir", "--git-common-dir").split("\n");
  if (top !== root || shared !== common || path.dirname(gitDir) !== path.join(common, "worktrees")
    || fs.realpathSync(gitDir) !== gitDir || git(root, "symbolic-ref", "HEAD") !== branch) {
    throw new Error("Fixture worktree does not match the expected repository and branch");
  }
  const registered = git(source, "worktree", "list", "--porcelain", "-z").split("\0\0");
  if (!registered.some(record => {
    const fields = record.split("\0");
    return fields.includes(`worktree ${root}`) && fields.includes(`branch ${branch}`);
  })) throw new Error("Fixture worktree is not registered");
  return root;
}

if (isEntryPoint(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    if (args[0] === "copy" && args.length === 3) copyFixture(args[1], args[2]);
    else if (args[0] === "seed" && args.length === 2) seedFixture(args[1]);
    else throw new Error("Invalid fixture arguments");
  } catch {
    process.stderr.write("Fixture setup failed. Expected copy <chain> <directory> or seed <directory>.\n");
    process.exitCode = 1;
  }
}
