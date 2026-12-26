import fs from "node:fs";
import path from "node:path";
import { run, git, gitEnv, gitInit, entry, writeLog, writeMetaFile } from "./helpers.mjs";
import { chainFixture } from "./chains.mjs";

export const TARGETS = ["run.jsonl", "meta.json", "report.md"];
export const GOAL = "Add a retry counter to the status output so each step records its retries";

export function projectFor(chain, options = {}) {
  return chainFixture(chain).makeProject(options);
}

export function runIn(project, args, options = {}) {
  return run(project, args, { env: gitEnv(project), ...options });
}

export function seed(project, chain, meta = {}) {
  writeLog(project, [entry(1, chainFixture(chain).firstStep)]);
  writeMetaFile(project, { id: project.id, goal: GOAL, ...(chain === "openspec" ? { chain } : {}), ...meta });
  return project;
}

export function addTemps(project) {
  return TARGETS.map((name, i) => {
    const file = path.join(project.agentDir, `${name}.${800001 + i}.tmp`);
    fs.writeFileSync(file, `abandoned ${name}\n`);
    return file;
  });
}

// Preserve physical bytes and entry types without following symlinks.
export function snapshot(dir) {
  const entries = {};
  if (!fs.existsSync(dir)) return entries;
  for (const name of fs.readdirSync(dir).sort()) {
    const file = path.join(dir, name);
    const stat = fs.lstatSync(file);
    entries[name] = stat.isSymbolicLink() ? { link: fs.readlinkSync(file) }
      : stat.isDirectory() ? { entries: snapshot(file) } : fs.readFileSync(file);
  }
  return entries;
}

export function commitAll(project) {
  git(project, ["add", "-A"]);
  git(project, ["commit", "-q", "-m", "test: fixture state"]);
}

export function gitSnapshot(project) {
  const index = git(project, ["-C", project.root, "rev-parse", "--path-format=absolute", "--git-path", "index"]);
  return {
    files: snapshot(project.changeDir),
    index: fs.readFileSync(path.resolve(project.base, index)),
    refs: git(project, ["show-ref"]),
    head: git(project, ["-C", project.root, "rev-parse", "HEAD"]),
  };
}

export function isolatedProject(chain) {
  const main = projectFor(chain, { policy: { isolation: { require: true } } });
  gitInit(main);
  commitAll(main);
  const root = path.join(main.base, "linked");
  git(main, ["worktree", "add", "-q", "-b", "orchestrate/demo", root]);
  const changeDir = path.join(root, path.relative(main.root, main.changeDir));
  return { ...main, root, changeDir, agentDir: path.join(changeDir, "orchestrate"),
    planFile: chain === "openspec" ? null : path.join(changeDir, "plan.md") };
}

// Fault injection stays in a disposable CLI wrapper, with the real router as the normal entry point.
export function faultScript(p, body) {
  const file = path.join(p.base, "state-fault.mjs");
  fs.writeFileSync(file, `import fs from "node:fs";\n${body}\nawait import(${JSON.stringify(new URL("../scripts/route.mjs", import.meta.url).href)});\n`);
  return file;
}
