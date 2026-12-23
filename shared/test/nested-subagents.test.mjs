import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { cleanupAll } from "./helpers.mjs";
import { chains } from "./chains.mjs";

after(() => cleanupAll());

const BOLD_KEYWORD = /\*\*(MUST NOT|MUST|SHOULD NOT|SHOULD|MAY)\*\*/g;
const BARE_KEYWORD = /\b(MUST|SHOULD|MAY|SHALL|REQUIRED|RECOMMENDED|OPTIONAL)\b/;
const NO_TIER_WORD = /\b(sonnet|opus|haiku|fable|effort|tier|model)\b/i;

// The problems of one rule line in the form of ADR-004 (the full check runs in rules.test.mjs).
function ruleProblems(line) {
  const problems = [];
  const [given, when, then] = ["**GIVEN**", "**WHEN**", "**THEN**"].map((k) => line.indexOf(k));
  if (!(given >= 0 && given < when && when < then)) problems.push("GIVEN, WHEN, THEN missing or out of order");
  const keywords = [...line.matchAll(BOLD_KEYWORD)];
  if (keywords.length !== 1) problems.push(`${keywords.length} bold keywords, expected 1`);
  else if (keywords[0].index < then) problems.push("keyword before THEN");
  const bare = line.replace(/\*\*[^*]+\*\*/g, " ").match(BARE_KEYWORD);
  if (bare) problems.push(`unbolded keyword ${bare[1]}`);
  return problems;
}

// ---- Phase 2: the sixth anti-stall rule of both orchestrator skills ----------------------------

const SKILLS = Object.fromEntries(chains.map(({ id, skill }) => [id, path.resolve(import.meta.dirname, "../../skills", skill, "SKILL.md")]));

// The `## Anti-stall rules` section: from its heading to the next `## ` heading.
function antiStall(file) {
  const lines = fs.readFileSync(file, "utf8").split("\n");
  const start = lines.indexOf("## Anti-stall rules");
  assert.ok(start >= 0, `no anti-stall section in ${file}`);
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith("## ")) end++;
  return lines.slice(start + 1, end);
}

const sixthRule = (file) => antiStall(file).filter((l) => l.includes("**GIVEN**"))[5];

test("the sixth rule of both skills ignores a hand-back from a subagent the orchestrator did not launch", () => {
  for (const [chain, file] of Object.entries(SKILLS)) {
    const rule = sixthRule(file);
    assert.ok(rule, `${chain}: no sixth rule`);
    for (const needle of ["hand-back", "did not launch for the current step", "**MUST NOT**", "result file", "`next`", "own report"]) {
      assert.ok(rule.includes(needle), `${chain}: sixth rule lacks "${needle}"`);
    }
    assert.deepEqual(ruleProblems(rule), [], chain);
    assert.doesNotMatch(rule, NO_TIER_WORD, chain);
  }
});

test("the sixth rule is the same line in both skills", () => {
  for (const file of Object.values(SKILLS)) assert.equal(sixthRule(file), sixthRule(SKILLS[chains[0].id]));
});

test("child notifications never certify a whole native step token total", () => {
  for (const file of Object.values(SKILLS)) {
    const source = fs.readFileSync(file, "utf8");
    assert.match(source, /Notification `subagent_tokens` covers the final request only/);
    assert.match(source, /strip step-authored `usage`, `usageEvidence` and handoff identity/);
    assert.match(source, /router measures the settled step tree at `next`/);
    assert.match(source, /child notifications never complete the step/);
  }
});

test("the intro of both anti-stall sections names the sixth rule", () => {
  for (const [chain, file] of Object.entries(SKILLS)) {
    const intro = antiStall(file).find((l) => l.startsWith("Rules "));
    assert.ok(intro, `${chain}: no intro line`);
    assert.match(intro, /Rules 1, 2, 3 and 6 hold for every `run` step/, chain);
    assert.match(intro, /Rules 1 and 6 also hold for the archive subagent/, chain);
  }
});
