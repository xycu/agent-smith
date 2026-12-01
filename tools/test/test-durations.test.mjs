import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { discoverTests } from "../test-shards.mjs";

function durationProblems(files, durations) {
  const suite = new Set(files);
  const keys = new Set([...suite, ...Object.keys(durations)]);
  const problems = [];
  for (const file of [...keys].sort()) {
    const key = JSON.stringify(file);
    if (!suite.has(file)) {
      problems.push(`Remove ${key} from tools/test-durations.json.`);
    } else if (!Object.hasOwn(durations, file)) {
      problems.push(`Add ${key} to tools/test-durations.json and set its value to measured seconds.`);
    } else if (!Number.isFinite(durations[file]) || durations[file] <= 0) {
      problems.push(`Set ${key} in tools/test-durations.json to a finite, positive number of seconds.`);
    }
  }
  return problems;
}

test("duration diagnostics name every key to add, remove or remeasure in path order", () => {
  const files = ["tools/test/new.test.mjs", "tools/test/invalid.test.mjs"];
  const durations = { "tools/test/old.test.mjs": 1, "tools/test/invalid.test.mjs": 0, "README.md": 1 };
  assert.deepEqual(durationProblems(files, durations), [
    'Remove "README.md" from tools/test-durations.json.',
    'Set "tools/test/invalid.test.mjs" in tools/test-durations.json to a finite, positive number of seconds.',
    'Add "tools/test/new.test.mjs" to tools/test-durations.json and set its value to measured seconds.',
    'Remove "tools/test/old.test.mjs" from tools/test-durations.json.',
  ]);
});

test("every suite file has a measured duration and every duration belongs to the suite", () => {
  const durations = JSON.parse(fs.readFileSync(new URL("../test-durations.json", import.meta.url), "utf8"));
  const problems = durationProblems(discoverTests(), durations);
  assert.equal(problems.length, 0, problems.join("\n"));
});
