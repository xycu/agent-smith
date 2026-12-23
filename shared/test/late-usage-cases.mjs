import fs from "node:fs";
import path from "node:path";
import { run, git, gitAvailable, gitEnv } from "./helpers.mjs";

export const skip = !gitAvailable() && "git is not available";
export const FIG = { totalTokens: 1200, toolUses: 7, durationMs: 4500 };
export const FLAGS = ["--tokens", "1200", "--tool-uses", "7", "--duration-ms", "4500"];

// Every file under dir as { relative path: content }, for the byte-identical assertions.
export function snapshot(dir) {
  const files = {};
  const walk = (d) => {
    for (const name of fs.readdirSync(d).sort()) {
      const abs = path.join(d, name);
      if (fs.statSync(abs).isDirectory()) walk(abs);
      else files[path.relative(dir, abs)] = fs.readFileSync(abs, "utf8");
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return files;
}

export const usage = (project, n, extra = FLAGS) => run(project, ["usage", project.id, ...(n === null ? [] : [String(n)]), ...extra], { env: gitEnv(project) });
export const nextIn = (wt) => run(wt, ["next", wt.id], { env: gitEnv(wt) });

export const rel = (project) => path.relative(project.base, project.changeDir).split(path.sep).join("/");
export const subject = (project) => git(project, ["log", "-1", "--format=%s"]);
export const showNames = (project) => git(project, ["show", "--name-only", "--format=", "HEAD"]).split("\n").filter(Boolean);
export const folderStatus = (project) => git(project, ["status", "--porcelain", "--", rel(project)]);
export const blob = (project, file) => git(project, ["show", `HEAD:${rel(project)}/${file}`]);
