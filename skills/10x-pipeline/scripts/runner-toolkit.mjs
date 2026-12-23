// Two toolkit checks that run in different places. proveOpenspecCli runs inside the sandboxed permission probe, so it
// proves the CLI on the sandbox's PATH. Codex discovery runs on the host with the base configuration: app-server
// accepts no profile argument and cannot start inside the Linux sandbox (read-only CODEX_HOME, no nested user namespace).
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

// No pipe or socketpair: in Codex's Linux sandbox a stdin pipe fails the spawn with EPERM and a socketpair stdout drops
// a Node child's output (hosted runs 46464322977, 46464492609, 46464653499), so output goes to a scratch file.
export function proveOpenspecCli(scratch) {
  const file = path.join(scratch, "openspec-version");
  const fd = fs.openSync(file, "w", 0o600);
  let result;
  try { result = spawnSync("openspec", ["--version"], { timeout: 5000, stdio: ["ignore", fd, fd] }); }
  finally { fs.closeSync(fd); }
  if (result.error) throw result.error;
  const output = fs.readFileSync(file, "utf8").trim();
  if (result.status !== 0 || output !== "2.0.0") {
    throw new Error("OpenSpec 2.0.0 is required in the execution environment." + (output ? ` openspec --version: ${output}` : ""));
  }
}

export const CODEX_FAMILIES = Object.freeze(["luna", "sol", "terra", "astra"]);

function isNewer(version, current) {
  for (let i = 0; i < Math.max(version.length, current.length); i++) {
    const a = version[i] ?? "0";
    const b = current[i] ?? "0";
    if (a.length !== b.length) return a.length > b.length;
    if (a !== b) return a > b;
  }
  return false;
}

export function newestModel(rows, family, effort) {
  let model = null;
  let newest = [];
  for (const row of rows) {
    if (row?.hidden || typeof row?.model !== "string" || !Array.isArray(row.supportedReasoningEfforts)
      || !row.supportedReasoningEfforts.some(entry => entry?.reasoningEffort === effort)) continue;
    const match = /^gpt-(\d+(?:\.\d+)*)-([a-z]+)$/.exec(row.model);
    if (!match || match[2] !== family) continue;
    // Compare decimal components by magnitude without rounding wide version numbers.
    const version = match[1].split(".").map(part => part.replace(/^0+(?=\d)/, ""));
    if (model === null || isNewer(version, newest)) {
      model = row.model;
      newest = version;
    }
  }
  return model;
}

export class CodexDiscoveryError extends Error {
  constructor(stage, cause) {
    super(cause.message, { cause });
    this.stage = stage;
  }
}

export async function discoverCodex({ skill, family, effort, cwd, env }) {
  let stage = skill ? "skill" : "model";
  try {
    const root = fs.realpathSync(cwd);
    const child = spawn("codex", ["app-server", "--stdio"], { cwd, env, stdio: ["pipe", "pipe", "ignore"] });
    const closed = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
    // Awaited in finally; an early spawn error must not crash the host runner as an unhandled rejection.
    closed.catch(() => {});
    let expired = false;
    const timeout = setTimeout(() => { expired = true; child.kill("SIGKILL"); }, 10000);
    child.stdin.on("error", () => {});
    const send = (message) => child.stdin.write(JSON.stringify(message) + "\n");
    let pending = "";
    let received = 0;
    let expected = 1;
    let resolved;
    try {
      send({ method: "initialize", id: 1, params: { clientInfo: { name: "agent-smith", version: "1" }, capabilities: {} } });
      const requestModels = () => {
        expected = 3;
        send({ method: "model/list", id: expected, params: {} });
      };
      const missingSkill = () => new Error(`Codex cannot discover required skill ${skill} in ${root}.`);
      // One budget covers initialize and both requests. Count the raw bytes before decoding the JSONL stream.
      const decoder = new TextDecoder();
      discovery: for await (const chunk of child.stdout) {
        received += chunk.length;
        if (received > 4 * 1024 * 1024) throw new Error("Codex toolkit discovery exceeded its output limit.");
        const lines = decoder.decode(chunk, { stream: true }).split("\n");
        lines[0] = pending + lines[0];
        pending = lines.pop();
        for (const line of lines) {
          if (!line.trim()) continue;
          const message = JSON.parse(line);
          if (message.error) throw new Error("Codex toolkit discovery failed.");
          if (message.id !== expected) continue;
          if (expected === 1 && message.result) {
            send({ method: "initialized", params: {} });
            if (skill) {
              expected = 2;
              send({ method: "skills/list", id: expected, params: { cwds: [root], forceReload: true } });
            } else requestModels();
          } else if (expected === 2) {
            const rows = message.result?.data?.find(row => row.cwd === root)?.skills ?? [];
            const found = rows.filter(row => row.name === skill && row.enabled === true);
            if (found.length !== 1 || !path.isAbsolute(found[0].path) || !fs.statSync(found[0].path).isFile()) throw missingSkill();
            if (!family) { resolved = null; break discovery; }
            stage = "model";
            requestModels();
          } else if (expected === 3) {
            if (!Array.isArray(message.result?.data)) throw new Error("Codex returned an invalid model list.");
            if (message.result.nextCursor != null) throw new Error("Codex returned a paginated model list.");
            resolved = newestModel(message.result.data, family, effort);
            break discovery;
          }
        }
      }
      if (!expired && resolved === undefined) {
        throw stage === "skill" ? missingSkill() : new Error("Codex closed before returning the model list.");
      }
    } finally {
      child.stdin.end();
      child.kill();
      try { await closed; } finally { clearTimeout(timeout); }
    }
    // The timer also covers shutdown: a reply that already arrived stays valid.
    if (expired && resolved === undefined) throw new Error("Codex toolkit discovery timed out.");
    return resolved;
  } catch (error) {
    throw new CodexDiscoveryError(stage, error);
  }
}
