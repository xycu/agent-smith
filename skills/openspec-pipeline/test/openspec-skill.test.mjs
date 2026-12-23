// Content check of skills/openspec-pipeline/SKILL.md (ADR-013): frontmatter, the shared router path, --chain openspec on
// every router call, the anti-stall section copied from the 10x skill, no model alias, effort level or tier word, and
// the os- templates of policy.json resolving to prompt files. OPENSPEC_SKILL_PATH overrides the file, for the
// deliberate-break check.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pluginPolicy } from "../../../shared/scripts/state.mjs";
import { promptText, checkPrompts } from "../../../shared/scripts/flow.mjs";

const OS_SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKILL_DIR = path.resolve(OS_SKILL_DIR, "../10x-pipeline");
const skill = fs.readFileSync(process.env.OPENSPEC_SKILL_PATH || path.join(OS_SKILL_DIR, "SKILL.md"), "utf8");
const lines = skill.split("\n");
const tenx = fs.readFileSync(process.env.SKILL_PATH || path.join(SKILL_DIR, "SKILL.md"), "utf8").split("\n");
const POLICY = pluginPolicy();

const HEADING = "## Anti-stall rules";

// A section: from its heading to the next `## ` heading.
function section(all, heading) {
  const start = all.findIndex((l) => l === heading);
  assert.ok(start >= 0, `no ${heading} section`);
  let end = start + 1;
  while (end < all.length && !all[end].startsWith("## ")) end++;
  return all.slice(start, end);
}

// A loop branch: from the line starting `- **`<name>`**` to the next line that starts with `- **` or `## `.
function branch(name) {
  const start = lines.findIndex((l) => l.startsWith(`- **\`${name}\`**`));
  assert.ok(start >= 0, `no ${name} branch`);
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith("- **") && !lines[end].startsWith("## ")) end++;
  return lines.slice(start, end).join("\n");
}

// The fields of the first --- block; a `>` value takes the indented lines after it.
function frontmatter() {
  assert.equal(lines[0], "---", "frontmatter opens on line 1");
  const end = lines.indexOf("---", 1);
  assert.ok(end > 0, "frontmatter closes");
  const fields = {};
  let key = null;
  for (const line of lines.slice(1, end)) {
    const m = line.match(/^([a-z-]+):\s*(.*)$/);
    if (m) { key = m[1]; fields[key] = m[2] === ">" ? "" : m[2]; continue; }
    if (key && /^\s+/.test(line)) fields[key] = `${fields[key]} ${line.trim()}`.trim();
  }
  return fields;
}

// Rule form (ADR-004), as rules.test.mjs checks it: GIVEN, WHEN, THEN in order and one bold keyword after THEN.
const BOLD_KEYWORD = /\*\*(MUST NOT|MUST|SHOULD NOT|SHOULD|MAY)\*\*/g;
function ruleProblems(line) {
  const problems = [];
  const given = line.indexOf("**GIVEN**");
  const when = line.indexOf("**WHEN**");
  const then = line.indexOf("**THEN**");
  if (!(given >= 0 && given < when && when < then)) problems.push("GIVEN, WHEN, THEN missing or out of order");
  const keywords = [...line.matchAll(BOLD_KEYWORD)];
  if (keywords.length !== 1) problems.push(`${keywords.length} bold keywords, expected 1`);
  else if (keywords[0].index < then) problems.push("keyword before THEN");
  const bare = line.replace(/\*\*[^*]+\*\*/g, " ").match(/\b(MUST|SHOULD|MAY|SHALL|REQUIRED|RECOMMENDED|OPTIONAL)\b/);
  if (bare) problems.push(`unbolded keyword ${bare[1]}`);
  return problems;
}

test("frontmatter names the skill openspec-pipeline with its argument hint", () => {
  const fields = frontmatter();
  assert.equal(fields.name, "openspec-pipeline");
  assert.equal(fields["argument-hint"], "<change-name> [goal text] [--archive] [--rigor <level>] [--provider-mode <mode>] [--pr-comment]");
  assert.match(fields.description, /OpenSpec/);
  assert.match(fields.description, /explicit.*\/agent-smith:openspec-pipeline/);
});

test("frontmatter requires explicit invocation and preserves user invocation", () => {
  const fields = frontmatter();
  const block = lines.slice(1, lines.indexOf("---", 1)).join("\n");
  assert.equal([...block.matchAll(/^disable-model-invocation:/gm)].length, 1);
  assert.match(block, /^disable-model-invocation: true$/m);
  assert.equal(fields["disable-model-invocation"], "true");
  assert.equal(Object.hasOwn(fields, "user-invocable"), false);
});

test("the router is the shared 10x-pipeline route.mjs, and it exists next to the skill folder", () => {
  const router = lines.filter((l) => l.startsWith("Router: "));
  assert.equal(router.length, 1);
  assert.ok(router[0].includes('`ROUTER="${CLAUDE_SKILL_DIR}/../../shared/scripts/route.mjs"`'), router[0]);
  assert.ok(fs.statSync(path.resolve(OS_SKILL_DIR, "../../shared/scripts/route.mjs")).isFile());
  const pr = lines.find((l) => l.startsWith("PR comment script: "));
  assert.ok(pr && pr.includes('`PR_COMMENT="${CLAUDE_SKILL_DIR}/../../shared/scripts/pr-comment.mjs"`'), pr);
  assert.ok(fs.statSync(path.resolve(OS_SKILL_DIR, "../../shared/scripts/pr-comment.mjs")).isFile());
  // No copy of the router in the skill folder (ADR-013 D1): its scripts folder holds only the chain adapter and OpenSpec implementation.
  assert.deepEqual(fs.readdirSync(path.join(OS_SKILL_DIR, "scripts")).sort(), ["chain.mjs", "openspec.mjs"]);
});

test("the old base-directory placeholder is gone and Tuning names policy.json through ${CLAUDE_SKILL_DIR}", () => {
  assert.equal(skill.includes("<this skill's base directory>"), false);
  const tuning = lines.find((l) => l.includes("policy.json` holds the defaults"));
  assert.ok(tuning && tuning.startsWith("- `${CLAUDE_SKILL_DIR}/../../shared/policy.json`"), tuning);
  assert.ok(tuning.includes("live in `${CLAUDE_SKILL_DIR}/policy.json`"), tuning);
});

test("every router command line carries --chain openspec", () => {
  const calls = lines.filter((l) => l.includes('node "$ROUTER"'));
  assert.ok(calls.length >= 8, `expected the router calls, found ${calls.length}`);
  for (const line of calls) {
    // Each `node "$ROUTER"` occurrence on the line is followed by --chain openspec before the closing backtick.
    for (const m of line.matchAll(/node "\$ROUTER"[^`]*/g)) assert.match(m[0], / --chain openspec(?: |$)/, m[0]);
  }
  for (const cmd of ["init", "next", "status", "usage", "verify-archive"]) {
    assert.ok(calls.some((l) => l.includes(`node "$ROUTER" ${cmd} `)), `no ${cmd} call`);
  }
  assert.ok(calls.some((l) => /verify-archive <change-name> --chain openspec --path <archivePath>/.test(l)), "verify-archive with --path");
});

test("the anti-stall section equals the one of the 10x skill and follows the rule form", () => {
  assert.deepEqual(section(lines, HEADING), section(tenx, HEADING));
  const rules = section(lines, HEADING).filter((l) => l.includes("**GIVEN**"));
  assert.equal(rules.length, 6);
  assert.equal(lines.filter((l) => l.includes("**GIVEN**")).length, 6, "no other **GIVEN** line in the skill");
  for (const rule of rules) assert.deepEqual(ruleProblems(rule), [], rule);
});

test("the anti-stall section lies between ## Loop and ## PR comment (opt-in), and the steps it names exist", () => {
  const a = lines.indexOf("## Loop");
  const b = lines.indexOf(HEADING);
  const c = lines.indexOf("## PR comment (opt-in)");
  assert.ok(a >= 0 && a < b && b < c, "section is not between Loop and PR comment");
  for (const name of ["run", "done", "archive", "halt"]) {
    assert.ok(!branch(name).includes("**GIVEN**"), `${name} branch holds a rule line`);
  }
  assert.ok(branch("run").includes("anti-stall rules"));
  // Rule 1 continues the Loop at step 3 of `run` and at step 4 of `archive`.
  assert.match(branch("run"), /\n {2}3\. Find the last line of the subagent's reply that starts with `RESULT:`/);
  assert.match(branch("archive"), /\n {2}4\. Write no result file and do not call `next`/);
});

test("the skill names no model alias, effort level or tier word", () => {
  const models = [...new Set(POLICY.ladder.map((rung) => rung.model))];
  const efforts = [...new Set(POLICY.ladder.map((rung) => rung.effort))];
  assert.ok(models.length >= 3 && efforts.length >= 3);
  for (const word of [...models, "fable", ...efforts, "tier", "tiers"]) {
    assert.doesNotMatch(skill, new RegExp(`\\b${word}\\b`, "i"), word);
  }
  // The dispatch passes the router's values; no literal is hard-coded.
  assert.ok(lines.some((l) => l.includes("`model: <model>`, `effort: <effort>`")));
});

test("every os- step has a template, and every os- template resolves to existing prompt files", () => {
  const steps = Object.keys(POLICY.steps).filter((k) => k.startsWith("os-"));
  assert.deepEqual(steps.sort(), ["os-apply", "os-archive", "os-propose", "os-verify"]);
  const templates = Object.keys(POLICY.prompts).filter((k) => k.startsWith("os-"));
  for (const step of steps) assert.ok(templates.includes(step), `no template ${step}`);
  assert.ok(templates.includes("os-apply-fix"));
  for (const name of templates) {
    const parts = Array.isArray(POLICY.prompts[name]) ? POLICY.prompts[name] : [POLICY.prompts[name]];
    const refs = parts.map((part) => String(part).match(/^@openspec-pipeline\/prompts\/([A-Za-z0-9._-]+\.md)$/)).filter(Boolean);
    assert.ok(refs.length >= 1, `${name} references no prompt file`);
    for (const [, file] of refs) assert.ok(fs.statSync(path.join(OS_SKILL_DIR, "prompts", file)).isFile(), `${name}: ${file}`);
  }
  assert.ok(POLICY.prompts["os-apply-fix"].join("\n").includes("{findings}"));
});

// ---- the policy fragment and the @<skill>/prompts/ reference (ADR-013 Amendment 1) ------------

const readPolicy = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "policy.json"), "utf8"));

test("the OpenSpec policy fragment owns its steps, prompts and split assignments", () => {
  const tenxPolicy = readPolicy(SKILL_DIR);
  const fragment = readPolicy(OS_SKILL_DIR);
  assert.deepEqual(Object.keys(fragment).sort(), ["prompts", "splitProviders", "steps"]);
  assert.deepEqual(fragment.splitProviders, {
    openspec: { otherSteps: ["os-propose", "os-apply"], hostTemplates: { "os-apply-fix": "os-apply" } },
  });
  for (const block of ["steps", "prompts"]) {
    assert.ok(Object.keys(fragment[block]).every((k) => k.startsWith("os-")), block);
    assert.deepEqual(Object.keys(fragment[block]).filter((k) => Object.hasOwn(tenxPolicy[block], k)), [], block);
  }
  assert.deepEqual(Object.keys(pluginPolicy().steps).filter((k) => k.startsWith("os-")).sort(), ["os-apply", "os-archive", "os-propose", "os-verify"]);
});

test("every prompt of the plugin policy resolves, the @<skill>/prompts/ references included", () => {
  const policy = pluginPolicy();
  for (const name of Object.keys(policy.prompts).filter((key) => key !== "byFile")) assert.equal(typeof promptText(policy, name), "string", name);
  assert.doesNotThrow(() => checkPrompts(policy));
});

test("the resolver accepts @<skill>/prompts/<file>.md and rejects paths that leave the skills folder", () => {
  const text = (part) => promptText({ prompts: { t: [part] } }, "t");
  const apply = fs.readFileSync(path.join(OS_SKILL_DIR, "prompts/os-apply.md"), "utf8").trim();
  assert.equal(text("@openspec-pipeline/prompts/os-apply.md"), apply);
  assert.equal(text("@10x-pipeline/prompts/advisor.md"), text("@prompts/advisor.md"));
  assert.throws(() => text("@openspec-pipeline/prompts/../a.md"), /has a bad reference @openspec-pipeline\/prompts\/\.\.\/a\.md$/);
  assert.throws(() => text("@no-such-skill/prompts/a.md"), /refers to @no-such-skill\/prompts\/a\.md, which cannot be read$/);
  assert.throws(() => checkPrompts({ prompts: { t: "@no-such-skill/prompts/a.md" } }), /cannot be read\. The result file and the log are untouched/);
  // A skill name with a dot, a slash or a capital is no reference: the part stays literal text and reads no file.
  assert.equal(text("@Open/prompts/a.md"), "@Open/prompts/a.md");
  assert.equal(text("@../x/prompts/a.md"), "@../x/prompts/a.md");
});

// ---- Pull request (always), ADR-017 ---------------------------------------------------------

const PR_HEADING = "## Pull request (always)";

test("the OPEN_PR line points at the shared open-pr script, which exists", () => {
  const line = lines.find((l) => l.startsWith("Pull request script: "));
  assert.ok(line && line.includes('`OPEN_PR="${CLAUDE_SKILL_DIR}/../../shared/scripts/open-pr.mjs"`'), line);
  assert.ok(fs.statSync(path.resolve(OS_SKILL_DIR, "../../shared/scripts/open-pr.mjs")).isFile());
  // The PR comment line keeps its shape.
  assert.ok(lines.some((l) => l.startsWith("PR comment script: ")));
});

test("the pull request section follows ## PR comment (opt-in) and calls the script with --chain openspec", () => {
  const c = lines.indexOf("## PR comment (opt-in)");
  const p = lines.indexOf(PR_HEADING);
  assert.ok(c >= 0 && p > c, "pull request section is not after the PR comment section");
  const text = section(lines, PR_HEADING).join("\n");
  assert.match(text, /`cd "<run root>" && node "\$OPEN_PR" <change-name> --chain openspec`/);
  for (const m of skill.matchAll(/node "\$OPEN_PR"[^`]*/g)) assert.match(m[0], /--chain openspec/, m[0]);
  assert.match(text, /Pull request: NOT pushed, <reason>\. Branch <branch> is local only: <manual>/);
  assert.match(text, /never merges/);
  assert.ok(!text.includes("**GIVEN**"));
});

test("terminal branches reach publication and archive verifies before publishing", () => {
  for (const name of ["done", "archive", "halt"]) {
    const text = branch(name);
    assert.ok(text.includes("do the pull request step"), `${name}: publication reachable`);
    assert.ok(!text.includes("do the PR comment step"));
  }
  const archive = branch("archive");
  const verify = archive.indexOf("\n  5. Run ");
  const publish = archive.indexOf("do the pull request step");
  assert.ok(verify >= 0 && verify < publish);
  assert.ok(publish < archive.indexOf("On `archived: false`"));
  assert.match(branch("halt"), /Before you STOP, do the pull request step/);
  const owner = section(lines, PR_HEADING).join("\n");
  const open = owner.indexOf('node "$OPEN_PR"');
  const comment = owner.indexOf("do the PR comment step");
  assert.ok(open >= 0 && comment >= 0 && open < comment);
});

test("one chain-selected usage procedure is called before status and publication on every terminal path", () => {
  const call = 'node "$ROUTER" usage <change-name> <n> --usage-file "<usage-file>" --chain openspec';
  assert.equal(skill.split(call).length - 1, 1);
  assert.ok(section(lines, "## Late usage (before every end)").join("\n").includes(call));
  for (const name of ["done", "halt", "archive"]) {
    const text = branch(name);
    const late = text.indexOf('follow "Late usage (before every end)"');
    assert.ok(late >= 0, `${name}: missing late-usage call site`);
    assert.ok(late < text.indexOf('node "$ROUTER" status'), `${name}: before status`);
    assert.ok(late < text.indexOf("do the pull request step"), `${name}: before publication`);
  }
  const archive = branch("archive");
  const cutoff = archive.indexOf("A figure that arrives after step 3 has launched the archive subagent is dropped.");
  assert.ok(cutoff >= 0 && cutoff < archive.indexOf("\n  3. Call the Agent tool"));
});

test("the argument hint and Start step 1 name --rigor with its value and the goal text", () => {
  assert.ok(lines.some((l) => l.startsWith("argument-hint:") && l.includes("[--rigor <level>]")));
  const step = skill.slice(skill.indexOf("1. Parse the arguments"), skill.indexOf("\n2. "));
  for (const w of ["--rigor=<level>", "goal text", "lean", "standard", "thorough", "forward only when supplied"]) assert.ok(step.includes(w), w);
});

test("OpenSpec setup requires the custom verify workflow and tracked shared-skill discovery", () => {
  const start = section(lines, "## Start").join("\n");
  for (const text of ["OpenSpec 2.0.0", "openspec-propose", "openspec-apply-change", "openspec-verify-change",
    "custom-profile setup", "retain existing workflow selections", "propose,apply,verify", "openspec update",
    "openspec init --tools claude,codex --profile custom", "default core profile omits verify",
    "Profile configuration is global", "HOME and XDG paths", ".agents/skills/openspec-*/SKILL.md",
    "relative Claude links", "git status --porcelain -- .agents/skills .claude/skills",
    ".agents/skills/.openspec-target", "before creating run worktrees", "fresh child from the run root"]) {
    assert.ok(start.includes(text), text);
  }
  assert.match(start, /create the change with `openspec new change <change-name>` \(or the `openspec-propose` skill\)/);
  assert.doesNotMatch(start, /\/opsx:/);
});

test("the Bash timeout line names the three scripts and `timeout: 600000`, outside the anti-stall section, equal to the 10x copy", () => {
  const hits = lines.filter((l) => l.startsWith("Bash timeout: "));
  assert.equal(hits.length, 1, "exactly one Bash timeout line");
  for (const needle of ["route.mjs", "open-pr.mjs", "pr-comment.mjs", "`timeout: 600000`"]) {
    assert.ok(hits[0].includes(needle), `Bash timeout line names ${needle}`);
  }
  assert.equal(lines.indexOf(hits[0]), lines.findIndex((l) => l.startsWith("Pull request script: ")) + 1);
  assert.ok(!section(lines, HEADING).includes(hits[0]), "not inside the anti-stall section");
  assert.equal(hits[0], tenx.find((l) => l.startsWith("Bash timeout: ")));
});

test("archive reuses dispatch with its archive description override", () => {
  assert.match(branch("archive"), /Call the Agent tool with the same parameters as for `run`/);
  assert.ok(branch("run").includes('description: "agent-smith <change-name> step <n> <step>"'));
  assert.ok(branch("run").includes("override the description with `agent-smith <change-name> archive`"));
});

test("native intake passes the observed ID and uses router-supplied inputs for archive and late collection", () => {
  assert.ok(skill.includes('CLAUDE_USAGE="${CLAUDE_SKILL_DIR}/../../shared/scripts/claude-usage.mjs"'));
  assert.match(branch("run"), /node "\$ROUTER" next <change-name> --chain openspec --agent-id "<observed-id>"/);
  assert.doesNotMatch(branch("run"), /CLAUDE_USAGE|checkpoint/);
  assert.match(branch("archive"), /`collectorInput` verbatim on stdin to `cd "<run root>" && node "\$CLAUDE_USAGE" --agent-id "<observed-id>"/);
  const late = section(lines, "## Late usage (before every end)").join("\n");
  assert.match(late, /--usage-file "<usage-file>" --chain openspec/);
  assert.match(late, /For each numbered row with `collectorInput`, send that value verbatim on stdin/);
  assert.match(late, /Include no raw source paths or records/);
  assert.match(late, /Unlink the owned payload in a finally step/);
  assert.doesNotMatch(late, /node "\$ROUTER" next|--tokens N/);
});

// OpenSpec consumes the same setup owner with its chain selector.
test("Start step 3 consumes shared OpenSpec setup and retains run safety", () => {
  const start = skill.indexOf("\n3. Prepare run isolation");
  assert.ok(start >= 0);
  const setup = skill.slice(start, skill.indexOf("\n4. ", start));
  assert.ok(setup.includes('PREPARE_RUN="${CLAUDE_SKILL_DIR}/../../shared/scripts/prepare-run.mjs"'));
  assert.ok(setup.includes("Under Codex, resolve"));
  assert.ok(setup.includes("Keep `PREPARE_RUN` absolute and quoted"));
  assert.ok(setup.includes('cd "<root>" && node "$PREPARE_RUN" <change-name> --chain openspec'));
  assert.ok(setup.includes("`timeout: 600000`"));
  for (const text of ["exactly one JSON object", "reason: null", "absolute `root` and `runRoot`",
    "nonzero exit", "missing/malformed JSON", "non-null `reason`", "STOP before `init`",
    "returned `root`", "`runRoot` as `<root>` and `<run root>`", "not in the run (uncommitted in the main checkout)",
    "An ordinary resume leaves the worktree inputs as they are", "retry from the original project root",
    'case: "reused"', "copied: true", 'cd "<run root>" && node "$ROUTER" ... --chain openspec',
    "<run root>/<resultFile>", "Never commit, stash, reset or clean", "refs/agent-smith/",
    "name their side refs", "List the files, check the list", "retained original paths", "before removing the worktree",
    "(isolation off)", "`os-apply` commits its code itself", "the files of the change folder stay uncommitted"]) {
    assert.ok(setup.includes(text), text);
  }
  assert.doesNotMatch(skill, /git worktree|\bcp -|\bmkdir -p|check-ignore|info\/exclude/);
  assert.ok(fs.existsSync(path.resolve(OS_SKILL_DIR, "../../shared/scripts/prepare-run.mjs")));
});
