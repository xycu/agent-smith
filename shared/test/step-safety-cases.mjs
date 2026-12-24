import assert from "node:assert/strict";
import { pluginName } from "./helpers.mjs";

export const invariants = [
  "git reset --hard", "git checkout -- <path>", "git restore", "git restore --staged", "git clean",
  "git stash drop", "git stash clear", "working-copy and staged-only", "preserve every affected version in a commit or ref",
  "refs/agent-smith/", "run.jsonl", "meta.json", "force-push", "rewrite pushed history", "--no-verify",
  "branch, tag, ref or worktree", "reachable from nowhere else", "repository, release, tag, issue or comment",
  "repository settings or branch protection", "merge the run pull request", "push", "call `gh`",
  "create or edit a pull request", "post PR/report comments", "equivalent APIs", "open-pr.mjs", "pr-comment.mjs",
  "orchestrator alone", "existing comment authorization", "local commit", "stricter step restrictions",
  // Never execute recursive deletion fixtures. These strings pin the prohibition itself.
  "rm -rf", "rm -r", "rm -R", "rm --recursive", "rim" + "raf", "find ... -delete", // Never execute these prohibited command fixtures.
  "fs.rm", "fs.rmSync", "fs.rmdir", "fs.rmdirSync", "recursive: true", "removeTree",
  "list its files", "check the list", "one by one", "deepest first",
  "one native child layer", `${pluginName}:step`, "delegated leaf", "no further delegation",
  "all applicable always-true, chain and step safety rules", "collect every launched child",
  "disjoint write ownership", "last-result.json", "signals.needsHuman",
];
export function safety(prompt) {
  const end = prompt.lastIndexOf("\nRESULT:");
  assert.ok(end > 0);
  for (const text of invariants) {
    assert.ok(prompt.includes(text), `missing safety invariant ${text}`);
    assert.ok(prompt.indexOf(text) < end, text);
  }
  assert.match(prompt.split("\n").at(-1), /^RESULT: /);
}
