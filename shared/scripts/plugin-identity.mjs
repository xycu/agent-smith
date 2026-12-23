import fs from "node:fs";

const manifest = new URL("../../.claude-plugin/plugin.json", import.meta.url);

// Read on demand so the hooks handle a bad installation inside their fail-closed paths.
export function pluginIdentity() {
  let name;
  try {
    const fd = fs.openSync(manifest, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    try {
      if (!fs.fstatSync(fd).isFile()) throw new Error("expected a regular file");
      name = JSON.parse(fs.readFileSync(fd, "utf8"))?.name;
    } finally {
      fs.closeSync(fd);
    }
  } catch (error) {
    throw new Error(`Cannot read .claude-plugin/plugin.json: ${error.message}`, { cause: error });
  }
  if (typeof name !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
    throw new Error("Invalid name in .claude-plugin/plugin.json: use lowercase letters and digits separated by single hyphens.");
  }
  return {
    name,
    stepAgent: `${name}:step`,
    scoreAgent: `${name}:score`,
    command: skill => `/${name}:${skill}`,
  };
}
