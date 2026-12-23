import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { cleanupAll, git, gitAvailable, writeResult } from "./helpers.mjs";
import { chains } from "./chains.mjs";
import {
  undefinedProfile, CLAUDE_WARNING, CODEX_WARNING, permissionStderr, write, launch, assertRun, codex,
  linkedProject, allow,
} from "./init-permissions-cases.mjs";

after(cleanupAll);

test("split init on both chains warns about the real shared Git directory without changing refs or config", { skip: !gitAvailable() }, () => {
  for (const { id: chain } of chains) {
    const { main, worktree, common } = linkedProject(chain, true);
    const fixture = codex(worktree);
    fixture.setMode({ message: undefinedProfile("custom") });
    const codexConfig = write(path.join(worktree.root, ".codex/config.toml"), 'default_permissions = "custom"\n');
    const claudeConfig = allow(path.join(worktree.root, ".claude/settings.json"), "./unrelated");
    const paths = [codexConfig, claudeConfig, path.join(common, "config")];
    const contentsBefore = paths.map(file => fs.readFileSync(file));
    const refsBefore = git(main, ["show-ref"]);
    const warned = launch(worktree, fixture.env, ["--provider-mode", "split"]);
    const action = assertRun(warned);
    assert.equal(action.chain, chain);
    assert.equal(action.providerMode, "split");
    assert.deepEqual(new Set(Object.values(action.providersByStep)), new Set(["claude", "openai"]));
    assert.match(warned.stderr, CODEX_WARNING);
    assert.match(warned.stderr, CLAUDE_WARNING);
    const entries = ["objects", "refs", "logs"].map(name => `${JSON.stringify(path.join(common, name))} = "write"`);
    assert.ok(warned.stderr.includes(`[permissions."custom".filesystem]\n${entries.join("\n")}\n`), warned.stderr);
    assert.ok(!warned.stderr.includes(`${JSON.stringify(common)} = "write"`), "never the whole common dir");
    assert.ok(warned.stderr.includes(JSON.stringify({ sandbox: { filesystem: { allowWrite: [common] } } }, null, 2)));
    assert.match(warned.stderr, /access automatically.*sandboxed Git writes fail/);
    assert.deepEqual(paths.map(file => fs.readFileSync(file)), contentsBefore);
    assert.equal(git(main, ["show-ref"]), refsBefore);
    assert.equal(fixture.calls().length, 1);

    // Neutral replay returns the same action while repaired provider settings clear both warnings.
    fixture.setMode({});
    allow(claudeConfig, common);
    writeResult(worktree, { status: "orchestrator-error", note: "no child started" });
    const repaired = launch(worktree, fixture.env);
    assert.deepEqual(assertRun(repaired), { ...action, neutralRetry: { count: 1, cap: 2 } });
    assert.equal(permissionStderr(repaired.stderr), "");
    assert.equal(fixture.calls().length, 2);
    assert.deepEqual(fs.readFileSync(codexConfig), contentsBefore[0]);
    assert.equal(git(main, ["show-ref"]), refsBefore);
  }
});

test("both skill entry points display init stderr before dispatch and parse stdout independently", () => {
  for (const { skill } of chains) {
    const markdown = fs.readFileSync(new URL(`../../skills/${skill}/SKILL.md`, import.meta.url), "utf8");
    const init = markdown.split("\n").find(line => line.includes('node "$ROUTER" init'));
    assert.match(init, /Parse one JSON action from stdout/);
    assert.match(init, /Show init .* before dispatch, alongside any warnings from stderr/);
  }
});
