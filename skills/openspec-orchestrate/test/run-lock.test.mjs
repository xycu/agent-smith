import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cleanupAll, run, writeLog, writeMetaFile, entry } from "../../../shared/test/helpers.mjs";
import { makeOpenspecProject } from "./openspec-helpers.mjs";
import { runLockPath } from "../../../shared/scripts/state.mjs";
import { removeTree } from "../../../shared/scripts/remove-tree.mjs";

const lockDirs = [];
after(() => {
  cleanupAll();
  for (const dir of lockDirs.splice(0)) removeTree(dir);
});

const FLAGS = ["--tokens", "1200"];

function setup(project, extra = []) {
  writeLog(project, [entry(1, "plan")]);
  writeMetaFile(project, { id: "demo", goal: "fix typo", rigor: { level: "standard" } });
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "lock-")));
  lockDirs.push(tmp);
  const lock = path.join(tmp, path.basename(runLockPath(project.agentDir)));
  // runLockPath uses this process's os.tmpdir(); only the file name is reused.
  return { env: { TMPDIR: tmp }, tmp, lock, logFile: path.join(project.agentDir, "run.jsonl"), extra };
}

const usage = (project, env, chain = []) => run(project, ["usage", project.id, "1", ...FLAGS, ...chain], { env });
const leftovers = (tmp) => fs.readdirSync(tmp).filter((f) => f.endsWith(".lock") || f.endsWith(".tmp") || f.endsWith(".takeover"));

// A live pid that is not the router's own: the test process.
const holdLive = (lock) => fs.writeFileSync(lock, String(process.pid));

test("1.1e OpenSpec chain next halts on a held lock", () => {
  const project = makeOpenspecProject({ proposal: true, specs: 1, tasks: { done: 1 } });
  const { env, lock, logFile, tmp } = setup(project);
  holdLive(lock);
  const before = fs.readFileSync(logFile, "utf8");
  const res = run(project, ["next", project.id, "--chain", "openspec"], { env });
  assert.equal(res.status, 1);
  assert.match(res.json.reason, /Another init, next or usage/);
  assert.equal(fs.readFileSync(logFile, "utf8"), before);
  const u = usage(project, env, ["--chain", "openspec"]);
  assert.match(u.json.reason, /Another init, next or usage/);
  fs.unlinkSync(lock);
  assert.deepEqual(leftovers(tmp), []);
});
