import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { run, writeLog, entry, readMetaFile, writeMetaFile, gitEnv, gitInit, commitFiles, scratch } from "./helpers.mjs";
import { chainFixture } from "./chains.mjs";

export const runner = fileURLToPath(new URL("../scripts/run-claude.mjs", import.meta.url));
export const peer = fileURLToPath(new URL("./fake-claude.mjs", import.meta.url));
export const shell = path => "'" + path.replaceAll("'", "'\\''") + "'";

// Exercise the actual registrations, including both handlers for SubagentStop.
export function runHooks(root, input, env) {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(root, "hooks/hooks.json"), "utf8"));
  const groups = hooks[input.hook_event_name].filter(group => !group.matcher || group.matcher === (input.tool_name ?? input.source));
  assert.ok(groups.length, input.hook_event_name);
  return groups.flatMap(group => group.hooks).map(({ command, timeout }) => {
    const match = /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/(shared\/scripts\/[\w-]+\.mjs)"$/.exec(command);
    assert.ok(match, command);
    return spawnSync(process.execPath, [path.join(root, match[1])], {
      input: JSON.stringify(input), env: { ...env, CLAUDE_PLUGIN_ROOT: root }, encoding: "utf8", timeout: timeout * 1000,
    });
  });
}

export function fixture(chain = "10x", policy = {}, mode = {}, plugin) {
  const p = chainFixture(chain).makeProject({ id: chainFixture(chain).DATED_CHANGE, policy });
  gitInit(p);
  commitFiles(p, ["README.md"]);
  const dir = scratch().root;
  const tmp = path.join(dir, "tmp");
  fs.mkdirSync(tmp);
  fs.writeFileSync(path.join(dir, "claude"), "#!/bin/sh\nexec " + shell(process.execPath) + " " + shell(peer) + ' "$@"\n', { mode: 0o755 });
  fs.writeFileSync(path.join(dir, "openspec"), '#!/bin/sh\n[ "$1" = "--version" ] && echo 2.0.0\n', { mode: 0o755 });
  fs.writeFileSync(path.join(dir, "SKILL.md"), "# Fixture skill");
  const env = { ...gitEnv(p), CLAUDE_FIXTURE_DIR: dir, TMPDIR: tmp, PATH: dir + path.delimiter + process.env.PATH };
  const call = args => run(p, [...args, "--chain", chain], { env, script: plugin?.route });
  const action = call(["init", p.id, "--goal", "fix typo", "--host", "codex", "--provider-mode", "claude", "--rigor", "standard"]).json;
  assert.equal(action.action, "run", JSON.stringify(action));
  assert.equal(action.provider, "claude");
  const setMode = value => fs.writeFileSync(path.join(dir, "mode.json"), JSON.stringify({ chain, ...value }));
  setMode(mode);
  const execute = (input = action) => {
    const script = plugin ? path.join(plugin.root, "shared/scripts/run-claude.mjs") : runner;
    const result = spawnSync(process.execPath, [script, p.id, "--chain", chain], { cwd: p.root, env,
      encoding: "utf8", input: JSON.stringify(input), timeout: 15000 });
    assert.equal(result.error, undefined, result.error?.message);
    return JSON.parse(result.stdout);
  };
  return { p, action, execute, env, call, dir, tmp, setMode };
}

// A signing program that always fails stands in for a key the sandbox denies.
export function failingSigner(w) {
  const file = path.join(w.dir, "signing.gitconfig");
  fs.writeFileSync(file, "[commit]\n\tgpgsign = true\n[gpg]\n\tprogram = false\n");
  return file;
}

export function archiveFixture(chain) {
  const w = fixture(chain);
  const { p } = w;
  if (chain === "10x") {
    chainFixture("10x").writePlan(p, chainFixture("10x").planText({ done: 1 }));
    fs.writeFileSync(path.join(p.changeDir, "change.md"), "---\nchange_id: demo\nstatus: impl_reviewed\ncreated: 2026-01-01\n---\n");
    chainFixture("10x").writeReview(p, "plan-review", { verdict: "SOUND" });
    chainFixture("10x").writeReview(p, "impl-review", { verdict: "APPROVED" });
  } else {
    chainFixture("openspec").writeArtifacts(p, { proposal: true, design: true, specs: 1, tasks: { done: 1 }, verify: "Verdict: PASS\nCritical: 0\nWarnings: 0\n\n## Critical\n\n## Warnings\n" });
  }
  writeLog(p, [entry(1, chain === "10x" ? "implement" : "os-apply"), entry(2, chain === "10x" ? "impl-review" : "os-verify")]);
  writeMetaFile(p, { ...readMetaFile(p), archive: true });
  const archive = w.call(["next", p.id]).json;
  assert.equal(archive.action, "archive", JSON.stringify(archive));
  return { w, p, archive };
}
