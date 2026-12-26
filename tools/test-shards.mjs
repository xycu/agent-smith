// Greedy longest-first assignment using measured file durations in seconds.
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { run } from "node:test";
import { spec } from "node:test/reporters";
import { isEntryPoint } from "../shared/scripts/pr-common.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const PATTERNS = ["shared/test/*.test.mjs", "skills/10x-orchestrate/test/*.test.mjs", "skills/openspec-orchestrate/test/*.test.mjs", "tools/test/*.test.mjs"];

export function discoverTests(root = ROOT) {
  return fs.globSync(PATTERNS, { cwd: root });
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
    let root = ROOT;
    if (option !== -1 && args[option + 1]) {
      root = path.resolve(args[option + 1]);
      args.splice(option, 2);
    }
    const match = args.length === 1 && /^([1-9]\d*)\/([1-9]\d*)$/.exec(args[0]);
    if (!match) throw new Error("Usage: node tools/test-shards.mjs <index>/<total> [--root <folder>]");
    const index = Number(match[1]);
    const total = Number(match[2]);
    const files = discoverTests(root);
    if (!Number.isSafeInteger(index) || !Number.isSafeInteger(total) || index > total || total > files.length) {
      throw new Error("Shard index must be between 1 and total, with at most one shard per test file");
    }
    const durations = JSON.parse(fs.readFileSync(new URL("./test-durations.json", import.meta.url), "utf8"));
    const selected = splitTests(files, durations, total)[index - 1];
    await runShard(selected, root);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
