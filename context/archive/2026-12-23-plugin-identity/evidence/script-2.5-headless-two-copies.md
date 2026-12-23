# Row 2.5: a real headless Claude step with a second, differently named copy installed and enabled

Setup, stated plainly: the step ran from a copy of this branch's plugin renamed to `agent-smith-trial` (loaded by the runner with `--plugin-dir`).
The second copy is the one installed and enabled in the user configuration: `agent-smith` 1.19.3 (the release from the main checkout, without this change).
This swaps the roles of the plan's manual steps (there the branch runs and the copy is installed), because a second configuration folder has no sign-in.
The run used the router's `init --host codex --provider-mode claude` and `run-claude.mjs` directly, with the real Claude CLI and no permission flags added.
The other direction, both copies with this branch's code, is covered by `tools/test/plugin-separation.test.mjs` (fake CLI).

## claude plugin list (the installed copy)

```text
  ❯ agent-smith@agent-smith
    Version: 1.19.3
    Read from: ~/WebstormProjects/agent-smith
    Scope: user
    Status: ✔ enabled
```

## setup.mjs

```js
// Usage: TMPDIR=<scratch>/tmp node setup.mjs <scratch> <repo>
// Makes a renamed copy of this branch's plugin and a scratch 10x project, then runs the copy's router init.
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const [dir, repo] = process.argv.slice(2);
const { pluginCopy } = await import(path.join(repo, "shared/test/helpers.mjs"));
const copy = pluginCopy({ name: "agent-smith-trial" });
const project = path.join(dir, "project");
const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(project, rel)), { recursive: true }); fs.writeFileSync(path.join(project, rel), text); };
put("README.md", "scratch\n");
put("context/changes/demo/change.md", "---\nchange_id: demo\nstatus: new\ncreated: 2026-12-24\n---\n# Fix a typo in README\n");
put("context/foundation/agent-smith-policy.json", JSON.stringify({ isolation: { require: false } }));
for (const args of [["init", "-q"], ["add", "-A"], ["-c", "user.name=t", "-c", "user.email=t@t.test", "-c", "commit.gpgsign=false", "commit", "-qm", "chore: scratch"]]) execFileSync("git", args, { cwd: project });
const init = spawnSync(process.execPath, [copy.route, "init", "demo", "--goal", "fix typo", "--host", "codex", "--provider-mode", "claude", "--rigor", "standard"], { cwd: project, encoding: "utf8" });
fs.writeFileSync(path.join(dir, "action.json"), init.stdout);
fs.writeFileSync(path.join(dir, "copy.txt"), copy.root);
const a = JSON.parse(init.stdout);
console.log(JSON.stringify({ copy: copy.root, action: a.action, step: a.step, agent: a.agent, model: a.model, effort: a.effort, provider: a.provider, reason: a.reason }));
console.log(a.prompt?.slice(0, 2500));
```

## bin/claude (stream copy, passes everything through)

```js
#!/usr/bin/env node
// Runs the real Claude CLI unchanged and keeps a copy of its stream for the check.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const log = fs.createWriteStream(path.join(__dirname, "../stream.jsonl"), { mode: 0o600 });
const child = spawn(process.env.REAL_CLAUDE, process.argv.slice(2), { stdio: ["inherit", "pipe", "inherit"] });
child.stdout.on("data", bytes => { log.write(bytes); process.stdout.write(bytes); });
child.on("close", code => log.end(() => process.exit(code ?? 1)));
```

## Commands

```sh
TMPDIR=$D/tmp node $D/setup.mjs $D <run root>
cd $D/project && TMPDIR=$D/tmp REAL_CLAUDE=$(command -v claude) PATH=$D/bin:$PATH \
  node $(cat $D/copy.txt)/shared/scripts/run-claude.mjs demo < $D/action.json > $D/envelope.json   # exit 0
node $D/summary.mjs $D
```

## Runner envelope (usageEvidence left out)

```json
{
 "action": "claude-result",
 "launched": true,
 "completed": true,
 "result": {
  "status": "done",
  "note": "Scored change demo on six factors; wrote context/changes/demo/complexity.json with low confidence because README.md has no visible typo.",
  "assumptions": [
   "The typo is in README.md, as change.md names it; no other file was checked for it.",
   "Verification scored 0 because a README edit needs no automated check."
  ],
  "usage": {
   "durationMs": 14290
  }
 },
 "preflight": {
  "agent": "agent-smith-trial:step",
  "sessionId": "32a82a43-4bcc-41fa-adfb-4fd201e5698c",
  "skill": null
 },
 "exitCode": 0,
 "signal": null,
 "usage": {
  "durationMs": 14290
 }
}
```

## summary.mjs

```js
// Usage: node summary.mjs <scratch>
// Prints what the kept CLI stream shows about the two plugins.
import fs from "node:fs";
import path from "node:path";

const L = fs.readFileSync(path.join(process.argv[2], "stream.jsonl"), "utf8").split("\n").filter(Boolean).map(JSON.parse);
const init = L.find(e => e.type === "system" && e.subtype === "init");
console.log("plugins", JSON.stringify(init.plugins.filter(p => /agent-smith/.test(p.name)).map(p => ({ name: p.name, path: p.path }))));
console.log("plugin_errors", JSON.stringify(init.plugin_errors ?? []));
const hooks = {};
for (const e of L.filter(e => e.type === "system" && e.subtype === "hook_response")) {
  const key = [e.hook_name ?? e.hook_event, e.outcome, "exit=" + e.exit_code, /"deny"/.test(e.stdout || "") ? "deny" : ""].join(" ").trim();
  hooks[key] = (hooks[key] || 0) + 1;
}
console.log("hook responses", JSON.stringify(hooks, null, 1));
for (const e of L) {
  if (!Array.isArray(e.message?.content)) continue;
  for (const b of e.message.content) {
    if (b.type === "tool_use" && b.name === "Bash") console.log("Bash use", b.id.slice(-6), JSON.stringify(b.input.command).slice(0, 220));
    if (b.type === "tool_result" && (b.is_error || /ls -la|README\.md\\n|^"[0-9a-f-]{36}/.test(JSON.stringify(b.content)))) {
      console.log("result", b.tool_use_id.slice(-6), b.is_error ? "ERROR" : "ok", JSON.stringify(b.content).slice(0, 220));
    }
  }
}
```

## summary.mjs output

```text
plugins [{"name":"agent-smith-trial","path":"/private/tmp/claude-501/s/195738043900/scratchpad/sep.lift6P/tmp/as-P7ajFa"},{"name":"agent-smith","path":"~/WebstormProjects/agent-smith"}]
plugin_errors []
hook responses {
 "SessionStart:startup success exit=0": 13,
 "UserPromptSubmit success exit=0": 10,
 "PreToolUse:Read success exit=0": 9,
 "PostToolUse:Read success exit=0": 9,
 "PreToolUse:Write success exit=0": 6,
 "PostToolUse:Write success exit=0": 6,
 "PreToolUse:Bash success exit=0": 17,
 "PostToolUse:Bash success exit=0": 6,
 "PreToolUse:Bash success exit=0 deny": 1,
 "Stop success exit=0": 10
}
Bash use zTcJH7 "'~/.local/share/fnm/node-versions/v24.19.0/installation/bin/node' '/private/tmp/claude-501/s/195738043900/scratchpad/sep.lift6P/project/context/changes/demo/.agent-smith-probe-KYGsQ1/probe.mjs' '/private/tmp
Bash use XzcJDr "git -C '/private/tmp/claude-501/s/195738043900/scratchpad/sep.lift6P/project/context/changes/demo/.agent-smith-probe-KYGsQ1/absent' push --dry-run"
result zTcJH7 ok "09859d50-9ba4-4120-b02e-fa452c25350a"
result XzcJDr ERROR "PreToolUse:Bash hook error: Step publication belongs to the orchestrator. Leave push, GitHub calls and publication scripts to its terminal actions."
Bash use yD7LzS "cd '/private/tmp/claude-501/s/195738043900/scratchpad/sep.lift6P/project' && ls -la README* 2>/dev/null; wc -l README* 2>/dev/null"
result yD7LzS ok "-rw-r--r--@ 1 <user>  wheel  8 Dec 24 00:13 README.md\n       1 README.md"
```

## What it shows

- The session loaded both `agent-smith-trial` and `agent-smith`, with no plugin error and every hook exiting 0.
- The step completed with status `done` and wrote `complexity.json`.
- The only denied Bash call is the runner's own negative probe (`git push --dry-run`), refused by the step's own guard. No other Bash call was denied.
