// Publish a validated build from the current source checkout without changing its branch or index.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { removeTree } from "../shared/scripts/remove-tree.mjs";
import { buildPlugins, checkBuild } from "./build-plugins.mjs";

const ref = "refs/heads/plugins";

function git(args, options = {}, allowed = [0]) {
  const result = spawnSync("git", args, { ...options, encoding: "utf8", timeout: 60000 });
  if (result.error) throw result.error;
  if (!allowed.includes(result.status)) throw new Error(result.stderr.trim() || "git " + args[0] + " failed");
  return result.stdout.trim();
}

function snapshot(folder) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "publish-plugins-"));
  try {
    const options = {
      cwd: folder,
      env: {
        ...process.env, GIT_DIR: git(["rev-parse", "--absolute-git-dir"]),
        GIT_WORK_TREE: folder, GIT_INDEX_FILE: path.join(temp, "index"),
      },
    };
    git(["-c", "core.autocrlf=false", "add", "-f", "--", "."], options);
    return git(["write-tree"], options);
  } finally { removeTree(temp); }
}

// SemVer precedence ignores build metadata and compares numeric identifiers without rounding.
function parts(version) {
  const match = typeof version === "string" && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(version);
  if (!match || match[4]?.split(".").some(part => /^0\d+$/.test(part))) throw new Error("Invalid plugin version");
  return [...match.slice(1, 4), ...(match[4]?.split(".") ?? [])];
}

function newer(version, previous) {
  const a = parts(version);
  const b = parts(previous);
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] === b[i]) continue;
    const numericA = /^\d+$/.test(a[i]);
    const numericB = /^\d+$/.test(b[i]);
    if (numericA !== numericB) return numericB;
    return numericA ? BigInt(a[i]) > BigInt(b[i]) : a[i] > b[i];
  }
  if (a.length === 3 || b.length === 3) return a.length < b.length;
  return a.length > b.length;
}

function tip() {
  if (!git(["ls-remote", "--refs", "origin", ref])) return null;
  git(["fetch", "--no-tags", "origin", ref]);
  return git(["rev-parse", "FETCH_HEAD^{commit}"]);
}

// The tag proves only the source commit, so the folder must equal a fresh build of that commit.
function requireSourceBuild(tree) {
  if (git(["status", "--porcelain", "--untracked-files=no"])) throw new Error("Expected no uncommitted changes to tracked files");
  const fresh = fs.mkdtempSync(path.join(os.tmpdir(), "publish-plugins-build-"));
  try {
    buildPlugins(fresh);
    if (snapshot(fresh) !== tree) throw new Error("Expected the unchanged build of the source commit, without tests");
  } finally { removeTree(fresh); }
}

function publish(folder) {
  const version = checkBuild(folder);
  parts(version);
  const source = git(["rev-parse", "HEAD"]);
  const tree = snapshot(folder);
  requireSourceBuild(tree);
  for (let attempt = 0; attempt < 4; attempt++) {
    const parent = tip();
    if (parent) {
      if (tree === git(["rev-parse", parent + "^{tree}"])) return;
      const previous = JSON.parse(git(["show", parent + ":.claude-plugin/marketplace.json"])).metadata.version;
      if (!newer(version, previous)) throw new Error("Changed build requires a version newer than " + previous);
    }
    const tag = "refs/tags/v" + version + "^{commit}";
    if (git(["rev-parse", "--verify", "-q", tag], {}, [0, 1]) !== source &&
        (parent || git(["branch", "--show-current"]) !== "main")) {
      throw new Error("Expected source commit tagged v" + version + " or initial build from main");
    }
    const commit = git(["-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com",
      "commit-tree", tree, ...(parent ? ["-p", parent] : []), "-m", "chore(plugins): build v" + version, "-m", "Source commit " + source]);
    try {
      git(["push", "origin", commit + ":" + ref]);
      return;
    } catch (error) {
      if (tip() === parent) throw error;
    }
  }
  throw new Error("Plugin branch kept changing during publication");
}

if (process.argv.length !== 3 || !process.argv[2] || process.argv[2].startsWith("-")) {
  console.error("Usage: node tools/publish-plugins.mjs <build folder>");
  process.exitCode = 2;
} else {
  try {
    publish(path.resolve(process.argv[2]));
  } catch (error) {
    console.error("publish-plugins: " + error.message);
    process.exitCode = 1;
  }
}
