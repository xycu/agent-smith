// Greedy longest-first assignment using measured file durations in seconds.
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { run } from "node:test";
import { spec } from "node:test/reporters";
import { isEntryPoint } from "../shared/scripts/pr-common.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const REPOSITORY = "tools/test/*.test.mjs";
const PATTERNS = ["shared/test/*.test.mjs", "skills/*/test/*.test.mjs"];

export function discoverTests(root = ROOT) {
  return fs.globSync([...PATTERNS, REPOSITORY], { cwd: root });
}

// CI runs the shared and skill tests from the built copies (--root), and only the repository tests from the checkout.
export function selectTests(copy) {
  return copy ? fs.globSync(PATTERNS, { cwd: copy }) : fs.globSync(REPOSITORY, { cwd: ROOT });
}

export function splitTests(files, durations, count) {
  const seconds = (file) => durations[file] ?? 5;
  const shards = Array.from({ length: count }, () => ({ files: [], seconds: 0 }));
  for (const file of files.toSorted().sort((a, b) => seconds(b) - seconds(a))) {
    const shard = shards.reduce((best, candidate) => candidate.seconds < best.seconds ? candidate : best);
    shard.files.push(file);
    shard.seconds += seconds(file);
  }
  return shards.map((shard) => shard.files);
}

export async function runShard(files, root = ROOT) {
  // The API preserves file order, while the CLI sorts file arguments alphabetically.
  const tests = run({ files, concurrency: 2, coverage: true, cwd: root });
  tests.on("test:fail", () => { process.exitCode = 1; });
  await pipeline(tests, new spec(), process.stdout);
}

if (isEntryPoint(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    const option = args.indexOf("--root");
    let copy;
    if (option !== -1 && args[option + 1]) {
      copy = path.resolve(args[option + 1]);
      args.splice(option, 2);
    }
    const match = args.length === 1 && /^([1-9]\d*)\/([1-9]\d*)$/.exec(args[0]);
    if (!match) throw new Error("Usage: node tools/test-shards.mjs <index>/<total> [--root <folder>]");
    const index = Number(match[1]);
    const total = Number(match[2]);
    const files = selectTests(copy);
    if (!Number.isSafeInteger(index) || !Number.isSafeInteger(total) || index > total || total > files.length) {
      throw new Error("Shard index must be between 1 and total, with at most one shard per test file");
    }
    const durations = JSON.parse(fs.readFileSync(new URL("./test-durations.json", import.meta.url), "utf8"));
    const selected = splitTests(files, durations, total)[index - 1];
    await runShard(selected, copy);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
