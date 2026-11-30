import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { configsFor } from "./live-kpi-run.mjs";
import { recordBytes, recordPath, summaryMarkdown, validateRecord } from "./live-kpi.mjs";
import { isEntryPoint } from "../skills/10x-pipeline/scripts/pr-common.mjs";
import { removeTree } from "../skills/10x-pipeline/scripts/remove-tree.mjs";

const ref = "refs/heads/kpi-history";
const maxBytes = 1024 * 1024;

function artifactBytes(folder, expected) {
  if (!fs.lstatSync(folder).isDirectory() || fs.readdirSync(folder).join("\n") !== "record.json") {
    throw new Error("invalid artifact layout");
  }
  const fd = fs.openSync(path.join(folder, "record.json"), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size === 0 || stat.size > maxBytes) throw new Error("invalid artifact size");
    const bytes = Buffer.alloc(stat.size + 1);
    const count = fs.readSync(fd, bytes, 0, bytes.length, 0);
    if (count !== stat.size) throw new Error("artifact changed");
    const data = bytes.subarray(0, count);
    const record = validateRecord(JSON.parse(data.toString("utf8")), expected);
    if (record.sourceCommit !== expected.sourceCommit || !data.equals(Buffer.from(recordBytes(record)))) throw new Error("invalid artifact encoding");
    return data;
  } finally { fs.closeSync(fd); }
}

// download-artifact v8 extracts a lone matching artifact straight into the path, without its named folder.
// The identity check in artifactBytes still decides which configuration such a record belongs to.
const flatLayout = artifacts => fs.readdirSync(artifacts).join("\n") === "record.json";
const folderOf = (artifacts, name) => flatLayout(artifacts) ? artifacts : path.join(artifacts, name);

// The run table lists every selected configuration; an artifact that fails validation shows as missing or rejected.
export function runSummary({ artifacts, cadence, chain, providerMode, runId, runAttempt, sourceCommit }) {
  return summaryMarkdown(`Live KPI run ${runId} attempt ${runAttempt} (${cadence})`, configsFor(cadence, chain, providerMode).map(c => {
    const identity = { chain: c.chain, providerMode: c.providerMode, runId, runAttempt, sourceCommit };
    let record = null;
    try { record = JSON.parse(artifactBytes(folderOf(artifacts, `kpi-${runId}-${runAttempt}-${c.chain}-${c.providerMode}`), identity).toString("utf8")); } catch {}
    return { ...c, record };
  }));
}

// A dedicated bare Git directory and index append only fixed data paths. No artifact or history file is executed.
export function publishHistory({ artifacts, cadence, chain, providerMode, runId, runAttempt, sourceCommit, remote, token }) {
  const configs = configsFor(cadence, chain, providerMode);
  const expectedNames = new Set();
  const errors = new Set();
  const entries = [];
  if (fs.realpathSync(artifacts) !== artifacts) throw new Error("invalid artifact root");
  for (const { chain, providerMode } of configs) {
    const identity = { chain, providerMode, runId, runAttempt, sourceCommit };
    const dest = recordPath(identity);
    const name = `kpi-${runId}-${runAttempt}-${chain}-${providerMode}`;
    expectedNames.add(name);
    try {
      entries.push({ dest, name, data: artifactBytes(folderOf(artifacts, name), identity) });
    } catch { errors.add(name); }
  }
  if (!flatLayout(artifacts) && fs.readdirSync(artifacts).some(name => !expectedNames.has(name))) errors.add("unexpected-artifact");
  if (!entries.length) return [...errors];
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), "kpi-history-"));
  const env = {
    PATH: process.env.PATH, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0",
    GIT_AUTHOR_NAME: "Agent Smith KPI", GIT_COMMITTER_NAME: "Agent Smith KPI",
    GIT_AUTHOR_EMAIL: "live-kpi@users.noreply.github.com", GIT_COMMITTER_EMAIL: "live-kpi@users.noreply.github.com",
  };
  if (token) {
    if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\.git$/.test(remote)) throw new Error("invalid publisher origin");
    Object.assign(env, {
      GIT_ALLOW_PROTOCOL: "https", GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: `http.${remote}.extraheader`,
      GIT_CONFIG_VALUE_0: "AUTHORIZATION: basic " + Buffer.from("x-access-token:" + token).toString("base64"),
    });
  } else {
    if (!path.isAbsolute(remote)) throw new Error("expected local origin");
    env.GIT_ALLOW_PROTOCOL = "file";
  }
  function git(args, input, allowed = [0]) {
    const r = spawnSync("git", args, { cwd: bare, env, input, encoding: "utf8", timeout: 60000, maxBuffer: 2 * maxBytes });
    if (r.error || !allowed.includes(r.status)) throw new Error("history git operation failed");
    return { code: r.status, value: r.stdout.trimEnd() };
  }
  try {
    git(["init", "--bare", "--template=", "--initial-branch=kpi-history"]);
    for (let attempt = 0; attempt < 4; attempt++) {
      let parent = null;
      if (git(["ls-remote", "--exit-code", "--refs", remote, ref], undefined, [0, 2]).code === 0) {
        git(["fetch", "--no-tags", remote, ref]);
        parent = git(["rev-parse", "FETCH_HEAD^{commit}"]).value;
      }
      git(parent ? ["read-tree", parent] : ["read-tree", "--empty"]);
      let added = 0;
      for (const { dest, name, data } of entries) {
        const blob = git(["hash-object", "-w", "--stdin"], data).value;
        if (parent) {
          const parts = dest.split("/");
          let collision = false;
          for (let i = 1; i < parts.length; i++) {
            const row = git(["ls-tree", parent, "--", parts.slice(0, i).join("/")]).value;
            if (row && !row.startsWith("040000 tree ")) { collision = true; break; }
          }
          const row = git(["ls-tree", parent, "--", dest]).value;
          if (collision || row) {
            if (collision || row !== `100644 blob ${blob}\t${dest}`) errors.add(name);
            continue;
          }
        }
        git(["update-index", "--add", "--cacheinfo", `100644,${blob},${dest}`]);
        added++;
      }
      if (!added) return [...errors];
      const tree = git(["write-tree"]).value;
      const commit = git(["commit-tree", tree, ...(parent ? ["-p", parent] : []), "-m", `chore(kpi): append run ${runId} attempt ${runAttempt}`]).value;
      if (git(["push", "--porcelain", remote, `${commit}:${ref}`], undefined, [0, 1]).code === 0) return [...errors];
    }
    throw new Error("history append retries exhausted");
  } finally { removeTree(bare); }
}

if (isEntryPoint(import.meta.url)) {
  try {
    const run = { artifacts: process.argv[2], cadence: process.argv[3], chain: process.argv[4], providerMode: process.argv[5],
      runId: process.env.GITHUB_RUN_ID, runAttempt: process.env.GITHUB_RUN_ATTEMPT, sourceCommit: process.env.GITHUB_SHA };
    // The summary is written first, so a failed push still leaves the run table.
    if (process.env.GITHUB_STEP_SUMMARY) {
      try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, runSummary(run)); } catch { console.error("KPI run summary failed."); }
    }
    const errors = publishHistory({ ...run, remote: `https://github.com/${process.env.GITHUB_REPOSITORY}.git`, token: process.env.KPI_HISTORY_TOKEN });
    if (errors.length) {
      console.error("Missing or rejected configurations:", errors.join(", "));
      process.exitCode = 1;
    }
  } catch { console.error("KPI history publication failed."); process.exitCode = 1; }
}
