import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { cleanupAll, run, next, writeResult, readReportFile, preUpgradeDispatch } from "../../../shared/test/helpers.mjs";
import { makeOpenspecProject, initOpenspec, writeArtifacts } from "./openspec-helpers.mjs";

after(cleanupAll);
const PRICES = { prices: { usdPerMillionTokens: { opus: 30, sonnet: 6, haiku: 2 } } };

// ---- 2.x report.md and status ----------------------------------------------------------------

// Sets a file's mtime 5 s ahead, so the router sees it as written after the step started.
function later(file) {
  const t = new Date(Date.now() + 5000);
  fs.utimesSync(file, t, t);
}

const statusOf = (project, extra = []) => {
  const res = run(project, ["status", project.id, ...extra]);
  assert.equal(res.status, 0, res.stdout + res.stderr);
  return res.json;
};

const BLENDED = "at a blended rate (USD per million tokens, no input/output split)";

test("2.5 an OpenSpec run gets the same report line and status object", () => {
  const project = makeOpenspecProject({ policy: PRICES });
  const first = initOpenspec(project, "add a thing");
  assert.equal(first.status, 0, first.stdout);
  assert.equal(first.json.step, "os-propose");
  writeArtifacts(project, { proposal: true, specs: 1, tasks: { open: 1 } });
  for (const f of ["proposal.md", "tasks.md", "specs/cap-1/spec.md"]) later(path.join(project.changeDir, f));
  preUpgradeDispatch(project);
  writeResult(project, { status: "done", note: "proposed", usage: { totalTokens: 250_000 } });
  assert.equal(next(project).status, 0);
  const price = PRICES.prices.usdPerMillionTokens[first.json.model];
  const st = statusOf(project, ["--chain", "openspec", "--report"]);
  assert.deepEqual(st.cost, { usd: price / 4, currency: "USD", rate: "blended", priced: 1, withFigures: 1, unpriced: [] });
  assert.equal(st.steps[0].cost, price / 4);
  assert.ok(readReportFile(project).includes(`Cost (estimate): $${(price / 4).toFixed(2)} ${BLENDED} · priced 1 of 1 steps with a token figure\n`));

  const plain = makeOpenspecProject();
  assert.equal(initOpenspec(plain, "add a thing").status, 0);
  const plainStatus = statusOf(plain, ["--chain", "openspec"]);
  assert.equal(Object.hasOwn(plainStatus, "cost"), false);
});
