// Only the headless runner sets this binding. Native sessions keep their existing hook behavior.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { pluginIdentity } from "./plugin-identity.mjs";

export const pluginRoot = fs.realpathSync(fileURLToPath(new URL("../../", import.meta.url)));
export const digest = (value) => createHash("sha256").update(value).digest("hex");

export function guardRevision(root, agent) {
  const { stepAgent, scoreAgent } = pluginIdentity();
  if (![stepAgent, scoreAgent].includes(agent)) throw new Error("Unsupported Claude agent.");
  return digest(["hooks/hooks.json", "shared/scripts/step-guard.mjs", "shared/scripts/plugin-identity.mjs",
    "shared/scripts/claude-hook.mjs", "shared/scripts/claude-capture-hook.mjs",
    "shared/scripts/claude-capture-data.mjs", `agents/${agent.split(":")[1]}.md`]
    .map(file => digest(fs.readFileSync(path.join(root, file)))).join("/"));
}

async function receipt() {
  const { stepAgent } = pluginIdentity();
  const session = process.env.AGENT_SMITH_CLAUDE_SESSION;
  if (!session) return;
  const agent = process.env.AGENT_SMITH_CLAUDE_AGENT;
  const chunks = [];
  let size = 0;
  for await (const bytes of process.stdin) {
    size += bytes.length;
    if (size > 8 * 1024 * 1024) throw new Error("Oversized Claude lifecycle event.");
    chunks.push(bytes);
  }
  const event = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size)));
  if (event.session_id !== session || event.agent_type !== (event.agent_id ? stepAgent : agent)
      || fs.realpathSync(process.env.CLAUDE_PLUGIN_ROOT) !== pluginRoot) throw new Error("Claude lifecycle identity mismatch.");
  const record = { session, event: event.hook_event_name, agent: event.agent_type, id: event.agent_id };
  switch (record.event) {
    case "SessionStart":
      if (event.agent_id !== undefined || event.source !== "startup" || fs.realpathSync(event.cwd) !== fs.realpathSync(process.cwd())) {
        throw new Error("Expected the fresh guarded main session.");
      }
      record.root = pluginRoot;
      record.revision = guardRevision(pluginRoot, agent);
      break;
    case "SubagentStart":
    case "SubagentStop":
      if (typeof record.id !== "string" || !record.id) throw new Error("Missing native leaf identity.");
      break;
    case "Stop":
      if (event.agent_id !== undefined || typeof event.last_assistant_message !== "string") throw new Error("Missing enclosing stop.");
      record.reply = digest(event.last_assistant_message);
      record.idle = Array.isArray(event.background_tasks) && !event.background_tasks.length
        && Array.isArray(event.session_crons) && !event.session_crons.length;
      break;
    default: throw new Error("Unexpected Claude lifecycle event.");
  }
  // Hook result stream comes from the CLI. Don't add evidence or transcripts to the model's context.
  process.stderr.write("agent-smith-hook " + JSON.stringify(record) + "\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  receipt().catch(error => { process.stderr.write(error.message + "\n"); process.exitCode = 2; });
}
