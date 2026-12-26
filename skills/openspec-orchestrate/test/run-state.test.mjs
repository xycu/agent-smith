import test, { after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { cleanupAll } from "../../../shared/test/helpers.mjs";
import { makeOpenspecProject } from "./openspec-helpers.mjs";
import { runLockPath } from "../../../shared/scripts/state.mjs";
import { runIn, seed, addTemps, snapshot, faultScript } from "../../../shared/test/run-state-cases.mjs";

after(cleanupAll);

test("OpenSpec writers revalidate selected metadata while holding the run lock", () => {
  const p = seed(makeOpenspecProject(), "openspec");
  const file = path.join(p.agentDir, "meta.json");
  const lock = runLockPath(p.agentDir);
  const script = faultScript(p, `
    const read = fs.readFileSync;
    fs.readFileSync = (file, ...args) => {
      if (file === ${JSON.stringify(file)} && fs.existsSync(${JSON.stringify(lock)})) return "{private damage";
      return read(file, ...args);
    };
  `);
  addTemps(p);
  const before = snapshot(p.changeDir);
  for (const args of [
    ["init", p.id], ["next", p.id], ["usage", p.id, "1", "--tokens", "4"], ["status", p.id, "--report"],
  ]) {
    const res = runIn(p, [...args, "--chain", "openspec"], { script });
    assert.equal(res.status, 1, res.stdout);
    assert.equal(res.json.action, "halt");
    assert.ok(res.json.reason.includes(`${file}: Invalid JSON`), res.stdout);
    assert.deepEqual(snapshot(p.changeDir), before);
  }
});
