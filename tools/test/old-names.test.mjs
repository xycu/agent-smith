// Guard (ADR-026, Amendment 4): the names of version 1 stay in history, in the upgrade notes and in the code that
// recognizes the data of version 1.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const REPO = path.resolve(import.meta.dirname, "../..");
const SELF = "tools/test/old-names.test.mjs";
const OLD = /agent-smith|AGENT_SMITH|Agent Smith|10x-pipeline|openspec-pipeline|\}-pipeline/;

// Whole files and folders (with a final slash).
const PLACES = {
  "CHANGELOG.md": "history of the releases",
  "context/archive/": "closed changes, read-only",
  "context/changes/WAVES.md": "dated ledger with links to pull requests",
  "context/changes/first-attempt-drop-unmeasured/": "an open run of version 1",
  "context/changes/orchestrate-rename/": "the change that renames",
  "context/changes/workflow-integration-research/": "dated research",
  "context/foundation/health-check.md": "dated measurements with their commands and links",
  "context/foundation/lessons.md": "names of past reviews",
  "context/foundation/prd.md": "links to past pull requests and archived changes",
  "context/foundation/roadmap.md": "links to past pull requests and archived changes",
  "context/foundation/shape-notes.md": "notes of the discovery on 2026-10-29",
  "context/foundation/stack-assessment.md": "dated measurements with their links",
  "docs/ADR/": "the text of older decisions stays",
  "openspec/changes/archive/": "closed changes, read-only",
  "shared/test/leftover-policy.test.mjs": "tests the halt on the old policy file",
  "shared/test/old-runs.test.mjs": "tests the halt on old runs and the readers of old archives",
};

// Single lines. Each text matches exactly one line of its file.
const LINES = {
  ".claude-plugin/marketplace.json": ['"agent-smith": "10x-orchestrate"'],
  "shared/scripts/chains.mjs": [
    "Version 1 called it agent-smith.",
    'OLD_STATE_DIR = "agent-smith"',
    'OLD_POLICY_FILE = "context/foundation/agent-smith-policy.json"',
    "Finish open agent-smith runs with the last 1.x release first.",
    "has an agent-smith run at",
  ],
  "shared/scripts/prepare-run.mjs": ["An agent-smith setup of branch"],
  // Refs of version 1 can hold the only copy of failed work.
  "shared/scripts/step-guard.mjs": ["(?:orchestrate|agent-smith)"],
  "shared/test/README.md": ["| `old-runs.test.mjs` |"],
  "shared/test/step-guard.test.mjs": ["git update-ref refs/agent-smith/run/failed-1 HEAD"],
  // Published records and hashes depend on these two labels.
  "tools/live-kpi-diagnostics.mjs": ['"agent-smith/live-kpi/diagnostics-v1"'],
  "tools/live-kpi.mjs": ['"agent-smith/live-kpi/toolkit-v1\\0"'],
  "tools/test/repository-files.test.mjs": ["marketplace.renames, {", "inside a directory `agent-smith`"],
};

// Only the upgrade section, and elsewhere a link to it or into an archive.
const UPGRADE = ["README.md", "docs/REFERENCE.md"];
const HEADING = "## Upgrading from agent-smith";

function upgradeProblems(text) {
  let inside = false;
  const problems = [];
  for (const [index, line] of text.split("\n").entries()) {
    if (line.startsWith("## ")) inside = line === HEADING;
    const rest = line.replace(/\]\([^)]*(?:\/archive\/|#upgrading-from-)[^)]*\)/g, "]").replace("[Upgrading from agent-smith]", "");
    if (!inside && OLD.test(rest)) problems.push(index + 1);
  }
  return problems;
}

function lineProblems(text, allowed) {
  const lines = text.split("\n");
  const problems = lines.flatMap((line, i) => OLD.test(line) && !allowed.some((part) => line.includes(part)) ? [i + 1] : []);
  const unused = allowed.filter((part) => lines.filter((line) => OLD.test(line) && line.includes(part)).length !== 1);
  return { problems, unused };
}

const files = execFileSync("git", ["ls-files", "-z"], { cwd: REPO, encoding: "utf8" }).split("\0")
  .filter((file) => file && file !== SELF && fs.lstatSync(path.join(REPO, file), { throwIfNoEntry: false })?.isFile());
const read = (file) => fs.readFileSync(path.join(REPO, file), "utf8");
const placeOf = (file) => Object.keys(PLACES).find((place) => place.endsWith("/") ? file.startsWith(place) : file === place);

test("the names of version 1 appear only in the allowed places", () => {
  const found = [];
  const used = new Set();
  for (const file of files) {
    const place = placeOf(file);
    const text = read(file);
    if (place) {
      if (OLD.test(file) || OLD.test(text)) used.add(place);
      continue;
    }
    if (OLD.test(file)) found.push(`${file}: its path`);
    const { problems, unused } = UPGRADE.includes(file) ? { problems: upgradeProblems(text), unused: [] } : lineProblems(text, LINES[file] ?? []);
    found.push(...problems.map((line) => `${file}:${line}`), ...unused.map((part) => `${file}: not exactly one line has ${part}`));
  }
  assert.deepEqual(found, [], "use the new name, or add the place with a reason");
  assert.deepEqual(Object.keys(PLACES).filter((place) => !used.has(place)), [], "remove places that need no exception");
  assert.deepEqual([...Object.keys(LINES), ...UPGRADE].filter((file) => !files.includes(file)), [], "remove files that are gone");
});

test("both upgrade sections exist", () => {
  for (const file of UPGRADE) assert.ok(read(file).split("\n").includes(HEADING), file);
});

test("the guard finds an old name outside the upgrade section and a line entry that no longer matches", () => {
  const text = ["see [Upgrading from agent-smith](#upgrading-from-agent-smith)", "agent-smith", HEADING, "agent-smith", "## Next",
    "[a](context/archive/x-openspec-pipeline/plan.md)", "`skills/${chain}-pipeline`"].join("\n");
  assert.deepEqual(upgradeProblems(text), [2, 7]);
  assert.deepEqual(lineProblems("a = 'agent-smith'\nb = 'AGENT_SMITH'", ["a =", "c ="]), { problems: [2], unused: ["c ="] });
});
