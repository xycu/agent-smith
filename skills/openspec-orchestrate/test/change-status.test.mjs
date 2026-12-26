import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cleanupAll, run, writeLog, entry, writeMetaFile } from "../../../shared/test/helpers.mjs";
import { makeOpenspecProject } from "./openspec-helpers.mjs";

after(cleanupAll);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

test("an OpenSpec done has no changeStatus", () => {
  const project = makeOpenspecProject({ proposal: true, specs: 1, tasks: { done: 2, open: 0 }, verify: "Verdict: PASS\nCritical: 0\nWarnings: 0\n" });
  writeLog(project, [entry(1, "os-apply", { template: "os-apply" }), entry(2, "os-verify", { review: { verdict: "PASS", critical: 0, warnings: 0 } })]);
  writeMetaFile(project, { id: "demo", goal: "Add a thing", chain: "openspec" });
  const res = run(project, ["next", project.id]);
  assert.equal(res.json.action, "done", res.stdout);
  assert.equal("changeStatus" in res.json, false);
});

// ---- skill text ---------------------------------------------------------------

// From the line starting `- **`done`**` to the next line that starts with `- **` or `## `.
function doneBranch(rel) {
  const lines = fs.readFileSync(path.join(ROOT, rel), "utf8").split("\n");
  const start = lines.findIndex((l) => l.startsWith("- **`done`**"));
  assert.ok(start >= 0, "no done branch");
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith("- **") && !lines[end].startsWith("## ")) end++;
  return lines.slice(start, end).join("\n");
}

test("the OpenSpec done branch does not name changeStatus", () => {
  assert.equal(doneBranch("skills/openspec-orchestrate/SKILL.md").includes("changeStatus"), false);
});
