import { ruleProblems } from "../../../shared/test/rule-form.mjs";
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cleanupAll } from "../../../shared/test/helpers.mjs";

after(() => cleanupAll());

const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("os-apply.md commits the code by type, never chore, and no longer bans commits", () => {
  const text = fs.readFileSync(path.join(SKILL_DIR, "prompts/os-apply.md"), "utf8");
  const rule = text.split("\n").filter((l) => l.includes("**GIVEN**") && l.includes("Conventional Commits subject"));
  assert.equal(rule.length, 1);
  assert.match(rule[0], /`feat`, `fix`, `refactor`, `perf`, `test` or `docs`, never `chore`/);
  assert.match(rule[0], /stage those files one by one by name/);
  assert.match(rule[0], /leave every file under `openspec\/changes\/\{id\}\/` unstaged/);
  assert.deepEqual(ruleProblems(rule[0]), []);
  assert.doesNotMatch(text, /\*\*MUST NOT\*\* commit/);
  assert.ok(text.split("\n").some((l) => l.includes("**GIVEN**") && l.includes("**MUST NOT** stash")));
});
