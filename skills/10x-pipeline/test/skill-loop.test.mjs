// Content check of the `## Anti-stall rules` section of SKILL.md. Its rule form is checked in rules.test.mjs.
// It also pins the `## Pull request (always)` section and its place in the done, archive and halt branches (ADR-017).
// SKILL_PATH and OPENSPEC_SKILL_PATH override the files for deliberate-break checks.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../SKILL.md");
const skill = fs.readFileSync(process.env.SKILL_PATH || DEFAULT_PATH, "utf8");
const lines = skill.split("\n");

test("frontmatter requires explicit invocation and preserves user invocation", () => {
  assert.equal(lines[0], "---", "frontmatter opens on line 1");
  const end = lines.indexOf("---", 1);
  assert.ok(end > 0, "frontmatter closes");
  const block = lines.slice(1, end).join("\n");
  assert.equal([...block.matchAll(/^disable-model-invocation:/gm)].length, 1);
  assert.match(block, /^disable-model-invocation: true$/m);
  assert.doesNotMatch(block, /^user-invocable:/m);
  assert.match(block, /^name: 10x-pipeline$/m);
  const description = block.match(/^description: >\n((?:[ \t]+[^\n]*\n?)+)/m)?.[1];
  assert.ok(description, "folded description exists");
  assert.match(description, /10xDevs/);
  assert.match(description, /explicit.*\/agent-smith:10x-pipeline/s);
});

const REPO_ROOT = path.resolve(path.dirname(DEFAULT_PATH), "../..");
const readme = fs.readFileSync(path.join(REPO_ROOT, "README.md"), "utf8");

test("plugin descriptions agree on the explicit pipeline entry point", () => {
  const plugin = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ".claude-plugin/plugin.json"), "utf8"));
  const marketplace = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ".claude-plugin/marketplace.json"), "utf8"));
  assert.equal(plugin.description, marketplace.plugins[0].description);
  for (const pattern of [/10xDevs/, /OpenSpec/, /explicit slash commands/, /model and effort/]) {
    assert.match(plugin.description, pattern);
  }
});

test("README records Claude Code invocation compatibility and acceptance limits", () => {
  const start = readme.indexOf("### Claude Code invocation");
  assert.ok(start >= 0, "invocation guidance exists");
  const guidance = readme.slice(start, readme.indexOf("\n## ", start));
  for (const text of [
    "/agent-smith:10x-pipeline", "/agent-smith:openspec-pipeline",
    "disable-model-invocation: true", "pipeline this change", "claude -p", "/loop",
    "plain text", "Skill tool", "current user message", "after prose",
    "background work", "idle ceiling", "historical", "unverified", "pending",
    "https://code.claude.com/docs/en/skills#control-who-invokes-a-skill",
    "https://code.claude.com/docs/en/skills#where-you-write-the-skills-name",
    "https://code.claude.com/docs/en/headless#background-tasks-at-exit",
    "https://code.claude.com/docs/en/scheduled-tasks#run-a-prompt-repeatedly-with-loop",
  ]) assert.ok(guidance.includes(text), text);
});

const HEADING = "## Anti-stall rules";

// The section: from its heading to the next `## ` heading.
function section(heading = HEADING, sourceLines = lines) {
  const start = sourceLines.indexOf(heading);
  assert.ok(start >= 0, `no ${heading} section`);
  let end = start + 1;
  while (end < sourceLines.length && !sourceLines[end].startsWith("## ")) end++;
  return sourceLines.slice(start, end);
}

// A SKILL.md loop branch: from the line starting `- **`<name>`**` to the next line that starts with `- **` or `## `.
// Local copy of the helper in pr-comment.test.mjs, which is not exported.
function branch(name, sourceLines = lines) {
  const start = sourceLines.findIndex((l) => l.startsWith(`- **\`${name}\`**`));
  assert.ok(start >= 0, `no ${name} branch`);
  let end = start + 1;
  while (end < sourceLines.length && !sourceLines[end].startsWith("- **") && !sourceLines[end].startsWith("## ")) end++;
  return sourceLines.slice(start, end).join("\n");
}

const NEEDLES = [
  ["launch notice instead of a final report", "end its turn", "Loop at step 3"],
  ["without `usage`", "`next`", "same turn"],
  ["**MUST**", "`usage`", "result file", "drop"],
  ["done", "archive", "halt", "still running"],
  ["tool output", "nothing is running"],
  ["did not launch", "**MUST NOT**", "result file", "`next`", "own report"],
];

test("the section holds exactly six rule lines, and SKILL.md has no other **GIVEN** line", () => {
  const rules = section().filter((l) => l.includes("**GIVEN**"));
  assert.equal(rules.length, 6);
  assert.equal(lines.filter((l) => l.includes("**GIVEN**")).length, 6);
});

test("rule line k holds the needles of behavior k", () => {
  const rules = section().filter((l) => l.includes("**GIVEN**"));
  NEEDLES.forEach((needles, k) => {
    for (const needle of needles) {
      assert.ok(rules[k] && rules[k].includes(needle), `rule ${k + 1} lacks "${needle}"`);
    }
  });
});

test("the section lies between ## Loop and ## PR comment (opt-in), outside every Loop branch", () => {
  const a = lines.indexOf("## Loop");
  const b = lines.indexOf(HEADING);
  const c = lines.indexOf("## PR comment (opt-in)");
  assert.ok(a >= 0 && a < b && b < c, "section is not between Loop and PR comment");
  for (const name of ["run", "done", "archive", "halt"]) {
    assert.ok(!branch(name).includes("**GIVEN**"), `${name} branch holds a rule line`);
  }
});

test("the run branch points at the anti-stall rules", () => {
  assert.ok(branch("run").includes("anti-stall rules"));
});

test("the section names no model, effort or tier", () => {
  assert.doesNotMatch(section().join("\n"), /\b(sonnet|opus|haiku|fable|effort|tier|model)\b/i);
});

// ---- Pull request (always), ADR-017 ---------------------------------------------------------

const PR_HEADING = "## Pull request (always)";

// A section by heading: from it to the next `## ` heading.
function sectionOf(heading) {
  const start = lines.findIndex((l) => l === heading);
  assert.ok(start >= 0, `no ${heading} section`);
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith("## ")) end++;
  return lines.slice(start, end).join("\n");
}

test("the OPEN_PR line points at the open-pr script, which exists", () => {
  const line = lines.find((l) => l.startsWith("Pull request script: "));
  assert.ok(line && line.includes('`OPEN_PR="${CLAUDE_SKILL_DIR}/../../shared/scripts/open-pr.mjs"`'), line);
  assert.ok(fs.statSync(path.resolve(path.dirname(DEFAULT_PATH), "../../shared/scripts/open-pr.mjs")).isFile());
});

test("every script path names ${CLAUDE_SKILL_DIR}, and the old placeholder is gone", () => {
  assert.equal(skill.includes("<this skill's base directory>"), false);
  const dir = "${CLAUDE_SKILL_DIR}/";
  const router = lines.find((l) => l.startsWith("Router: "));
  assert.ok(router && router.includes('`ROUTER="' + dir + '../../shared/scripts/route.mjs"`'), router);
  const pr = lines.find((l) => l.startsWith("PR comment script: "));
  assert.ok(pr && pr.includes('`PR_COMMENT="' + dir + '../../shared/scripts/pr-comment.mjs"`'), pr);
  const tuning = lines.find((l) => l.includes("policy.json` holds the defaults"));
  assert.ok(tuning && tuning.startsWith("- `" + dir + "policy.json`"), tuning);
});

test("the pull request section follows ## PR comment (opt-in) and runs the script from the run root", () => {
  const c = lines.indexOf("## PR comment (opt-in)");
  const p = lines.indexOf(PR_HEADING);
  assert.ok(c >= 0 && p > c, "pull request section is not after the PR comment section");
  const text = sectionOf(PR_HEADING);
  assert.match(text, /`cd "<run root>" && node "\$OPEN_PR" <change-id>`/);
  assert.match(text, /Pull request: NOT pushed, <reason>\. Branch <branch> is local only: <manual>/);
  assert.match(text, /never merges/);
  assert.match(text, /isolation\.require: false/);
  assert.doesNotMatch(text, /\b(sonnet|opus|haiku|fable|effort|tier|tiers|model|low|medium|high|xhigh|max)\b/i);
  assert.ok(!text.includes("**GIVEN**"));
});

test("done, archive and halt reach publication before STOP, with comments owned by publication", () => {
  for (const name of ["done", "archive", "halt"]) {
    const text = branch(name);
    assert.ok(text.includes("do the pull request step"), `${name}: publication reachable`);
    assert.ok(!text.includes("do the PR comment step"), `${name}: comment selection has one owner`);
    assert.ok(!text.includes("prComment: true"));
  }
  const archive = branch("archive");
  assert.match(archive, /\n {2}4\. Write no result file and do not call `next`/);
  assert.match(archive, /\n {2}5\. Run `cd "<run root>" && node "\$ROUTER" verify-archive/);
  const step5 = archive.slice(archive.indexOf("\n  5. "));
  assert.ok(step5.includes("do the pull request step"));
  assert.ok(step5.indexOf("do the pull request step") < step5.indexOf("On `archived: false`"));
  assert.match(branch("halt"), /Before you STOP, do the pull request step/);
  const publication = sectionOf(PR_HEADING);
  const open = publication.indexOf('node "$OPEN_PR"');
  const comment = publication.indexOf("do the PR comment step");
  assert.ok(open >= 0 && comment >= 0 && open < comment);
  assert.match(publication, /saved terminal intent applies even when publication skips or fails/);
});

// ---- Late usage figure (ADR-019) -------------------------------------------------------------

test("late usage has one owner and precedes terminal status, publication and archive launch", () => {
  const owner = sectionOf("## Late usage (before every end)");
  const call = 'node "$ROUTER" usage <change-id> <n> --usage-file "<usage-file>"';
  assert.equal(skill.split(call).length - 1, 1);
  assert.ok(owner.includes(call));
  assert.match(owner, /Usage: step <n> <attached\|not attached>/);
  assert.match(owner, /no `orchestrator-error` result/);
  for (const name of ["done", "halt", "archive"]) {
    const text = branch(name);
    const late = text.indexOf('follow "Late usage (before every end)"');
    assert.ok(late >= 0, `${name}: missing late-usage call site`);
    assert.equal(text.split('follow "Late usage (before every end)"').length - 1, 1);
    assert.ok(late < text.indexOf('node "$ROUTER" status'), `${name}: late usage before status`);
    assert.ok(late < text.indexOf("do the pull request step"), `${name}: late usage before publication`);
  }
  const archive = branch("archive");
  const cutoff = archive.indexOf("A figure that arrives after step 3 has launched the archive subagent is dropped.");
  const launch = archive.indexOf("\n  3. Call the Agent tool");
  assert.ok(cutoff >= 0 && cutoff < launch, "archive cutoff is visible before launch");
  assert.ok(archive.indexOf('follow "Late usage') < launch);
});

test("the run branch points at rule 3 for a figure that arrives after next, and the Rules name usage as the one way in", () => {
  assert.match(branch("run"), /Rule 3 covers late usage/);
  assert.match(sectionOf("## Rules"), /`usage` command is the only way to add a usage figure to a logged step/);
});

test("the argument hint and Start step 1 name --rigor with its value and the goal text", () => {
  assert.ok(lines.some((l) => l.startsWith("argument-hint:") && l.includes("[--rigor <level>]")));
  const step = skill.slice(skill.indexOf("1. Parse the arguments"), skill.indexOf("\n2. "));
  assert.ok(step.includes("--rigor"));
  for (const w of ["--rigor=<level>", "goal text", "lean", "standard", "thorough", "forward only when supplied"]) assert.ok(step.includes(w), w);
});

test("the Bash timeout line names the three scripts and `timeout: 600000`, outside the anti-stall section", () => {
  const hits = lines.filter((l) => l.startsWith("Bash timeout: "));
  assert.equal(hits.length, 1, "exactly one Bash timeout line");
  for (const needle of ["route.mjs", "open-pr.mjs", "pr-comment.mjs", "`timeout: 600000`"]) {
    assert.ok(hits[0].includes(needle), `Bash timeout line names ${needle}`);
  }
  assert.equal(lines.indexOf(hits[0]), lines.findIndex((l) => l.startsWith("Pull request script: ")) + 1);
  assert.ok(!section().includes(hits[0]), "not inside the anti-stall section");
});

// Shared setup stays inside Start step 3, with explicit failure handling and the existing run safety rules.
test("Start step 3 consumes the shared setup result and retains run safety", () => {
  const start = skill.indexOf("\n3. Prepare run isolation");
  assert.ok(start >= 0);
  const setup = skill.slice(start, skill.indexOf("\n4. ", start));
  assert.ok(setup.includes('PREPARE_RUN="${CLAUDE_SKILL_DIR}/../../shared/scripts/prepare-run.mjs"'));
  assert.ok(setup.includes("Under Codex, resolve"));
  assert.ok(setup.includes("Keep `PREPARE_RUN` absolute and quoted"));
  assert.ok(setup.includes('cd "<root>" && node "$PREPARE_RUN" <change-id>'));
  assert.ok(setup.includes("`timeout: 600000`"));
  for (const text of ["exactly one JSON object", "reason: null", "absolute `root` and `runRoot`",
    "nonzero exit", "missing/malformed JSON", "non-null `reason`", "STOP before `init`",
    "returned `root`", "`runRoot` as `<root>` and `<run root>`", "not in the run (uncommitted in the main checkout)",
    "An ordinary resume leaves the worktree inputs as they are", "retry from the original project root",
    'case: "reused"', "copied: true", 'cd "<run root>" && node "$ROUTER"', "<run root>/<resultFile>",
    "Never commit, stash, reset or clean", "refs/agent-smith/", "name their side refs",
    "List the files, check the list", "retained original paths", "before removing the worktree"]) {
    assert.ok(setup.includes(text), text);
  }
  assert.doesNotMatch(skill, /git worktree|\bcp -|\bmkdir -p|check-ignore|info\/exclude/);
  assert.ok(fs.existsSync(path.resolve(path.dirname(DEFAULT_PATH), "../../shared/scripts/prepare-run.mjs")));
});

test("AGENTS assigns routing documentation to the reference for both skills", () => {
  const agents = fs.readFileSync(path.join(REPO_ROOT, "AGENTS.md"), "utf8");
  assert.match(agents, /Both `skills\/10x-pipeline\/SKILL.md` and `skills\/openspec-pipeline\/SKILL.md` name no literal models, effort levels or tiers/);
  assert.match(agents, /When you change tier logic[^\n]*update the routing bullets in `docs\/REFERENCE.md`/);
  assert.doesNotMatch(agents, /update the "How the tier moves"/);
});
