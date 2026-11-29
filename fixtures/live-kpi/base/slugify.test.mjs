import assert from "node:assert/strict";
import { test } from "node:test";
import { slugify } from "./slugify.mjs";

test("normalizes case and whitespace", () => {
  assert.equal(slugify("  Hello   World  "), "hello-world");
});

test("preserves a single literal dash", () => {
  assert.equal(slugify("Day-One"), "day-one");
});

test("accepts blank input", () => {
  assert.equal(slugify("   "), "");
});
