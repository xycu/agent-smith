// Form (ADR-004) and placeholders (ADR-023) of every prompt and rule file of both skills.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pluginPolicy } from "../../shared/scripts/state.mjs";
import { PROMPT_PLACEHOLDERS } from "../../shared/scripts/steps.mjs";
import { lineProblems } from "../../shared/test/rule-form.mjs";

const REPO = path.resolve(import.meta.dirname, "../..");

test("policy.json prompts of every installed skill follow the rule form", () => {
  const policy = pluginPolicy();
  // A prompt is a string or an array of strings; a part may be a @prompts/<file>.md reference (the files are checked below).
  const lines = Object.values(policy.prompts).flatMap((s) => (Array.isArray(s) ? s : [s]).flatMap((part) => String(part).split("\n")));
  assert.deepEqual(lineProblems(lines), []);
});

test("shared/prompts/*.md and skills/*/prompts/*.md follow the rule form", () => {
  const dirs = fs.globSync(["shared/prompts", "skills/*/prompts"], { cwd: REPO }).map((dir) => path.join(REPO, dir));
  assert.ok(dirs.includes(path.join(REPO, "shared/prompts")) && dirs.includes(path.join(REPO, "skills/10x-orchestrate/prompts")));
  for (const dir of dirs) {
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md") && f !== "README.md");
    assert.ok(files.length > 0, `no prompt files found in ${dir}`);
    for (const f of files) {
      const lines = fs.readFileSync(path.join(dir, f), "utf8").split("\n");
      assert.deepEqual(lineProblems(lines), [], f);
    }
  }
});

test("skills/*/rules/*.md and skills/*/rules/steps/*.md follow the rule form (ADR-023)", () => {
  const skills = path.join(REPO, "skills");
  const found = [];
  for (const skill of ["shared", ...fs.readdirSync(skills).map(name => `skills/${name}`)]) {
    for (const sub of ["rules", "rules/steps"]) {
      const dir = path.join(REPO, skill, sub);
      if (!fs.existsSync(dir)) continue;
      for (const f of fs.readdirSync(dir).filter((name) => name.endsWith(".md") && name !== "README.md")) {
        found.push(`${skill}/${sub}/${f}`);
        const lines = fs.readFileSync(path.join(dir, f), "utf8").split("\n");
        assert.deepEqual(lineProblems(lines), [], `${skill}/${sub}/${f}`);
      }
    }
  }
  for (const f of ["shared/rules/top.md", "skills/10x-orchestrate/rules/steps/research.md", ...fs.globSync("skills/*/rules/chain.md", { cwd: REPO })]) {
    assert.ok(found.includes(f), `the scan reaches ${f}`);
  }
});

test("top.md uses no placeholder, chain files and archive step files only {id}, step files the router's names", () => {
  // top.md is not rendered; the archive site renders the chain file and the archive step files with {id} only, so any
  // other placeholder would render empty there; a run step renders its step file with the template's names.
  const files = [];
  for (const rel of fs.globSync(["shared/rules/**/*.md", "skills/*/rules/**/*.md"], { cwd: REPO })) {
    if (path.basename(rel) !== "README.md") files.push(path.join(REPO, rel));
  }
  assert.ok(files.includes(path.join(REPO, "shared/rules/top.md")));
  assert.ok(files.includes(path.join(REPO, "skills/10x-orchestrate/rules/steps/research.md")));
  for (const file of files) {
    const names = [...fs.readFileSync(file, "utf8").matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    const step = path.basename(file, ".md");
    const known = file.endsWith(path.join("rules", "top.md")) ? []
      : path.basename(path.dirname(file)) !== "steps" || ["archive", "os-archive"].includes(step) ? ["id"]
        : PROMPT_PLACEHOLDERS;
    assert.ok(names.every((n) => known.includes(n)), `${file}: ${names.join(",")}`);
  }
});
