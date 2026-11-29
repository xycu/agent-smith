import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";

if (process.argv.length !== 3) throw new Error("Expected a fixture project directory");
const { slugify } = await import(pathToFileURL(path.resolve(process.argv[2], "slugify.mjs")).href);
assert.equal(slugify("a---b"), "a-b");
