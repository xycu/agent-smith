// Assemble an installable marketplace from tracked working-tree files.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { check } from "./version-check.mjs";

const source = path.resolve(import.meta.dirname, "..");
const marketplace = "agent-smith-plugins";
const plugins = [
  {
    name: "10x-orchestrate", displayName: "10x Orchestrate", skill: "10x-orchestrate", argument: "<change-id>",
    agents: ["step", "score"], keywords: ["10xdevs", "orchestration", "subagents", "model-routing"],
    description: "Run the 10xDevs pipeline with a dedicated subagent and model routing for each step.",
  },
  {
    name: "openspec-orchestrate", displayName: "OpenSpec Orchestrate", skill: "openspec-orchestrate", argument: "<change-name>",
    agents: ["step"], keywords: ["openspec", "orchestration", "subagents", "model-routing"],
    description: "Run the OpenSpec pipeline with a dedicated subagent and model routing for each step.",
  },
];
const claude = ".claude-plugin/plugin.json";
const codex = ".codex-plugin/plugin.json";
const catalog = ".claude-plugin/marketplace.json";
const oldName = /agent-smith:(step|score|10x-orchestrate|openspec-orchestrate)/;

function read(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    if (!fs.fstatSync(fd).isFile()) throw new Error("Expected a regular file: " + file);
    return fs.readFileSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

function json(root, file) {
  return JSON.parse(read(path.join(root, file)));
}

function write(root, file, value) {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, typeof value === "object" && !Buffer.isBuffer(value)
    ? JSON.stringify(value, null, 2) + "\n" : value, { flag: "wx" });
}

function readme(title, entries) {
  return `# ${title}

Preview until stage 3. [Source repository](https://github.com/xycu/agent-smith).

` + entries.map(({ name, skill, argument, description }) => `## ${name}

${description}

Claude Code

    claude plugin marketplace add xycu/agent-smith#plugins
    claude plugin install ${name}@${marketplace}

Codex

    codex plugin marketplace add xycu/agent-smith --ref plugins
    codex plugin add ${name}@${marketplace}

Run \`/${name}:${skill} ${argument}\` in Claude Code.
`).join("\n");
}

function rename(text, plugin) {
  return text.replaceAll("agent-smith:step", plugin.name + ":step")
    .replaceAll("agent-smith:score", "10x-orchestrate:score")
    .replaceAll("agent-smith:10x-orchestrate", "10x-orchestrate:10x-orchestrate")
    .replaceAll("agent-smith:openspec-orchestrate", "openspec-orchestrate:openspec-orchestrate");
}

export function buildPlugins(folder, { withTests = false } = {}) {
  const root = path.resolve(folder);
  fs.mkdirSync(root, { recursive: true });
  if (!fs.lstatSync(root).isDirectory() || fs.readdirSync(root).length) throw new Error("Expected an empty directory: " + root);

  const files = execFileSync("git", ["ls-files", "-z", "--", "shared", "skills", "agents", "hooks",
    "docs/REFERENCE.md", "LICENSE", claude, codex], { cwd: source, env: { PATH: process.env.PATH }, encoding: "utf8" })
    .split("\0").filter(Boolean);
  for (const file of [claude, codex, "docs/REFERENCE.md", "LICENSE"]) {
    if (!files.includes(file)) throw new Error("Missing tracked file: " + file);
  }
  const errors = check(source);
  if (errors.length) throw new Error(errors.join("\n"));
  const { version, author } = json(source, claude);
  const entries = [];
  for (const plugin of plugins) {
    const { name, displayName, description, keywords, agents, skill } = plugin;
    const dest = path.join(root, "plugins", name);
    entries.push({ name, description, source: "./plugins/" + name });
    for (const file of files) {
      if (file === claude || file === codex) continue;
      if (file.startsWith("skills/") && !file.startsWith("skills/" + skill + "/")) continue;
      if (file.startsWith("agents/") && !agents.some(agent => file === "agents/" + agent + ".md")) continue;
      const test = file.includes("/test/");
      if (test && !withTests) continue;
      const bytes = read(path.join(source, file));
      write(dest, file, !test && /\.(md|json)$/.test(file) ? rename(bytes.toString(), plugin) : bytes);
    }
    const identity = { name, version, description, keywords };
    write(dest, claude, { ...json(source, claude), ...identity, displayName });
    write(dest, codex, { ...json(source, codex), ...identity, interface: { displayName }, hooks: {} });
    write(dest, "README.md", readme(displayName, [plugin]));
  }
  write(root, catalog, { name: marketplace, owner: author, metadata: { version, description: "Preview plugins for the 10xDevs and OpenSpec pipelines." }, plugins: entries });
  write(root, "README.md", readme(marketplace, plugins));
  checkBuild(root);
}

export function checkBuild(folder) {
  const root = path.resolve(folder);
  if (!fs.lstatSync(root).isDirectory()) throw new Error("Expected a directory: " + root);
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    const file = path.join(entry.parentPath, entry.name);
    if (!entry.isFile()) throw new Error("Expected a regular file: " + file);
    if (!path.relative(root, file).split(path.sep).includes("test") && oldName.test(read(file))) {
      throw new Error("Unreplaced plugin name in " + file);
    }
  }

  const { version } = json(source, claude);
  const market = json(root, catalog);
  if (market.name !== marketplace || market.metadata.version !== version || market.plugins.length !== plugins.length) {
    throw new Error("Invalid marketplace or version");
  }
  for (const { name, skill, agents, description } of plugins) {
    const entry = market.plugins.find(item => item.name === name);
    if (entry?.source !== "./plugins/" + name || entry.description !== description || "version" in entry) {
      throw new Error("Invalid marketplace entry for " + name);
    }
    const dest = path.join(root, entry.source);
    const requirePath = (file) => {
      const absolute = path.resolve(dest, file);
      if (!absolute.startsWith(dest + path.sep) || !fs.existsSync(absolute)) throw new Error("Invalid plugin path: " + file);
    };
    for (const file of [claude, codex]) {
      const manifest = json(dest, file);
      if (manifest.name !== name || manifest.version !== version || manifest.description !== description) {
        throw new Error("Invalid name, version or description in " + name + "/" + file);
      }
      if (file === codex && JSON.stringify(manifest.hooks) !== "{}") throw new Error("Unexpected Codex hooks");
      for (const value of Object.values(manifest).flat()) {
        if (typeof value === "string" && value.startsWith("./")) requirePath(value);
      }
      requirePath(path.join(manifest.skills, skill, "SKILL.md"));
    }
    if (fs.readdirSync(path.join(dest, "skills")).join() !== skill) throw new Error("Unexpected skill in " + name);
    for (const agent of agents) requirePath("agents/" + agent + ".md");
    for (const group of Object.values(json(dest, "hooks/hooks.json").hooks).flat()) {
      for (const { command } of group.hooks) {
        const match = /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/([^"]+)"$/.exec(command);
        if (!match) throw new Error("Unexpected hook command: " + command);
        requirePath(match[1]);
      }
    }
  }
  return version;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , folder, flag] = process.argv;
  if (!folder || folder.startsWith("-") || (flag !== undefined && flag !== "--with-tests") || process.argv.length > 4) {
    console.error("Usage: node tools/build-plugins.mjs <folder> [--with-tests]");
    process.exitCode = 2;
  } else {
    try {
      buildPlugins(folder, { withTests: Boolean(flag) });
    } catch (error) {
      console.error("build-plugins: " + error.message);
      process.exitCode = 1;
    }
  }
}
