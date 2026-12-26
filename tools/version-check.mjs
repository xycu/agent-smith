// Version and description drift guard for the plugin package.
// The plugin version sits in four fields that must stay equal and be valid SemVer 2.0.0:
//   .claude-plugin/plugin.json       -> version
//   .codex-plugin/plugin.json        -> version
//   .claude-plugin/marketplace.json  -> metadata.version (no plugin entry may set version)
//   .release-please-manifest.json    -> "."
// release-please updates them together (release-please-config.json `extra-files`); this check fails
// if a manual edit, a bad updater config or a partial revert makes them differ.
// The two root manifests must share one name and description. Each catalog entry must repeat the name and the
// description that tools/build-plugins.mjs gives the released plugin.
// Plain node: built-ins only. Exit 0 when the fields agree, 1 otherwise.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { plugins } from "./build-plugins.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Official SemVer 2.0.0 expression from https://semver.org.
const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

function readJson(root, rel) {
  const file = path.join(root, rel);
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    throw new Error(`${rel} cannot be read`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${rel} is not valid JSON`);
  }
}

// Returns [label, version] for every tracked field. Throws when a file or a field is missing.
export function collect(root = ROOT) {
  const plugin = readJson(root, ".claude-plugin/plugin.json");
  const marketplace = readJson(root, ".claude-plugin/marketplace.json");
  const fields = [
    ["plugin.json:version", plugin.version],
    [".codex-plugin/plugin.json:version", readJson(root, ".codex-plugin/plugin.json").version],
    ["marketplace.json:metadata.version", marketplace.metadata?.version],
  ];
  fields.push([".release-please-manifest.json:.", readJson(root, ".release-please-manifest.json")["."]]);
  for (const [label, value] of fields) {
    if (typeof value !== "string") throw new Error(`${label} is missing`);
  }
  return fields;
}

// Returns error strings for invalid or unequal versions, names and descriptions.
export function check(root = ROOT) {
  let fields;
  try {
    fields = collect(root);
  } catch (error) {
    return [error.message];
  }
  const errors = [];
  const entries = readJson(root, ".claude-plugin/marketplace.json").plugins;
  if (Array.isArray(entries)) {
    entries.forEach((entry, i) => {
      if (entry && typeof entry === "object" && !Array.isArray(entry) && Object.hasOwn(entry, "version")) {
        errors.push(`marketplace.json:plugins[${i}].version must not be set (plugin.json:version is the plugin version)`);
      }
    });
  }
  const reference = fields[0][1];
  for (const [label, value] of fields) {
    if (!SEMVER.test(value)) errors.push(`${label} = ${JSON.stringify(value)} is not a SemVer 2.0.0 version`);
    else if (value !== reference) errors.push(`${label} = ${JSON.stringify(value)} (expected ${JSON.stringify(reference)})`);
  }
  const plugin = readJson(root, ".claude-plugin/plugin.json");
  const codex = readJson(root, ".codex-plugin/plugin.json");
  for (const key of ["name", "description"]) {
    if (typeof plugin[key] !== "string" || plugin[key].trim() === "") errors.push(`plugin.json:${key} must be a nonblank string`);
    else if (codex[key] !== plugin[key]) errors.push(`plugin.json:${key} and .codex-plugin/plugin.json:${key} must match exactly`);
  }
  const listed = Array.isArray(entries) ? entries : [];
  if (listed.length !== plugins.length) errors.push(`marketplace.json:plugins must list ${plugins.map(({ name }) => name).join(" and ")}`);
  else plugins.forEach((built, i) => {
    for (const key of ["name", "description"]) {
      if (listed[i]?.[key] !== built[key]) errors.push(`marketplace.json:plugins[${i}].${key} and tools/build-plugins.mjs must match exactly`);
    }
  });
  return errors;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const errors = check();
  if (errors.length > 0) {
    console.error("version-check: version or description fields drift or are invalid:");
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }
  console.log(`version-check: OK (${collect()[0][1]})`);
}
