// Two toolkit checks that run in different places. proveOpenspecCli runs inside the sandboxed permission probe, so it
// proves the CLI on the sandbox's PATH. proveCodexSkill runs on the host before that probe, with exec's profile, cwd and
// env: a nested app-server cannot start inside the Linux sandbox (read-only CODEX_HOME, no nested user namespace).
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

export async function proveCodexSkill({ skill, profile, cwd, env }) {
  const root = fs.realpathSync(cwd);
  const config = profile ? ["-c", `profile=${JSON.stringify(profile)}`] : [];
  const child = spawn("codex", [...config, "app-server", "--stdio"], { cwd, env, stdio: ["pipe", "pipe", "ignore"] });
  const closed = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
  // Awaited in finally; an early spawn error (no codex on PATH) must not crash the host runner as an unhandled rejection.
  closed.catch(() => {});
  const timeout = setTimeout(() => child.kill("SIGKILL"), 10000);
  child.stdin.on("error", () => {});
  const send = (message) => child.stdin.write(JSON.stringify(message) + "\n");
  child.stdout.setEncoding("utf8");
  let pending = "";
  let received = 0;
  try {
    send({ method: "initialize", id: 1, params: { clientInfo: { name: "agent-smith", version: "1" }, capabilities: {} } });
    for await (const chunk of child.stdout) {
      received += Buffer.byteLength(chunk);
      if (received > 4 * 1024 * 1024) throw new Error("Codex toolkit discovery exceeded its output limit.");
      const lines = chunk.split("\n");
      lines[0] = pending + lines[0];
      pending = lines.pop();
      for (const line of lines) {
        const message = JSON.parse(line);
        if (message.error) throw new Error("Codex toolkit discovery failed.");
        if (message.id === 1 && message.result) {
          send({ method: "initialized", params: {} });
          send({ method: "skills/list", id: 2, params: { cwds: [root], forceReload: true } });
        } else if (message.id === 2) {
          const rows = message.result?.data?.find(row => row.cwd === root)?.skills ?? [];
          const found = rows.filter(row => row.name === skill && row.enabled === true);
          if (found.length === 1 && path.isAbsolute(found[0].path) && fs.statSync(found[0].path).isFile()) return;
          throw new Error(`Codex cannot discover required skill ${skill} in ${root}.`);
        }
      }
    }
    throw new Error(`Codex cannot discover required skill ${skill} in ${root}.`);
  } finally {
    child.stdin.end();
    child.kill();
    try { await closed; } finally { clearTimeout(timeout); }
  }
}
