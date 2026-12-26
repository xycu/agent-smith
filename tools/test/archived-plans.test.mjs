// The Progress reader reads every archived plan as the reader before fences were tracked did.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { readPlan } from "../../skills/10x-orchestrate/scripts/state.mjs";

// A copy of the reader before fences were tracked, kept to pin the archive.
function oldReadPlan(text) {
  const res = { hasProgress: false, phases: 0, rows: 0, autoDone: 0, autoPending: 0, manualPending: [], phaseNames: [] };
  const idx = text.search(/^## Progress\s*$/m);
  if (idx < 0) return res;
  res.hasProgress = true;
  let section = null;
  for (const line of text.slice(idx).split(/\r?\n/)) {
    if (/^## /.test(line) && !/^## Progress\s*$/.test(line)) break;
    if (/^### Phase \d+/.test(line)) {
      res.phases++;
      section = null;
      res.phaseNames.push(line.match(/^### Phase (\d+)\s*:?\s*(.*)$/)[2].trim());
      continue;
    }
    if (/^#### Automated/.test(line)) { section = "auto"; continue; }
    if (/^#### Manual/.test(line)) { section = "manual"; continue; }
    const m = line.match(/^- \[( |x|X)\] (.*)$/);
    if (!m) continue;
    res.rows++;
    const done = m[1] !== " ";
    if (section === "manual") { if (!done) res.manualPending.push(m[2].trim()); }
    else if (done) res.autoDone++;
    else res.autoPending++;
  }
  return res;
}

const ARCHIVE = path.resolve(import.meta.dirname, "../../context/archive");
const FENCE_LINE = /^ {0,3}(`{3,}|~{3,})/;

test("archived plans read the same as with the old reader", () => {
  let compared = 0;
  for (const dir of fs.readdirSync(ARCHIVE)) {
    const file = path.join(ARCHIVE, dir, "plan.md");
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    const lines = text.split(/\r?\n/);
    const at = lines.findIndex((l) => /^## Progress\s*$/.test(l));
    // A future archived plan that quotes a fence in or after its Progress section is out of scope here.
    if (at >= 0 && lines.slice(at).some((l) => FENCE_LINE.test(l))) continue;
    const now = readPlan(file);
    const old = oldReadPlan(text);
    const got = {
      hasProgress: now.hasProgress, phases: now.phases, rows: now.rows, autoDone: now.autoDone,
      autoPending: now.autoPending, manualPending: now.manualPending, phaseNames: now.phaseList.map((p) => p.name),
    };
    assert.deepEqual(got, old, file);
    compared++;
  }
  assert.ok(compared > 0, "no archived plan was compared");
});
