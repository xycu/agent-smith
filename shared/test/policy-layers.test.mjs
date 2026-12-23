import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chains } from "./chains.mjs";
import { cleanupAll, copyShared, scratch } from "./helpers.mjs";

after(cleanupAll);

for (const { id, skill, firstStep } of chains) {
  test(`${id}: shared policy loads with this skill alone and rejects broken installed policies`, async () => {
    const { root } = scratch();
    copyShared(root);
    const dir = path.join(root, "skills", skill);
    const file = path.join(dir, "policy.json");
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(path.resolve(import.meta.dirname, "../../skills", skill, "policy.json"), file);
    const { pluginPolicy, loadPolicy } = await import(pathToFileURL(path.join(root, "shared/scripts/state.mjs")));
    const policy = pluginPolicy();
    assert.deepEqual(policy.steps, JSON.parse(fs.readFileSync(file, "utf8")).steps);
    assert.ok(policy.steps[firstStep]);
    assert.ok(policy.ladder.length);
    assert.ok(policy.prompts.suffix);
    assert.ok(policy.prompts[firstStep]);
    const reject = reason => { throw new Error(reason); };
    fs.unlinkSync(file);
    assert.throws(() => loadPolicy(reject), { message: `Cannot read ${file}` });
    fs.mkdirSync(file);
    assert.throws(() => loadPolicy(reject), { message: `Cannot read ${file}` });
  });
}
