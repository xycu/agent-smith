// Keep both identities even when a skill is absent. Ownership, archival lookup
// and publication locks must see runs created by the other installation.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const SHARED_DIR = path.resolve(import.meta.dirname, "..");
// The run folder inside a change folder. Version 1 called it agent-smith. Archives keep that name.
export const STATE_DIR = "orchestrate";
export const OLD_STATE_DIR = "agent-smith";
// The project policy of version 1, for both chains. A project that still has it gets this halt from every reader.
export const OLD_POLICY_FILE = "context/foundation/agent-smith-policy.json";
export const OLD_POLICY_HALT = `Found ${OLD_POLICY_FILE}, which this version does not read. ` +
  "Finish open agent-smith runs with the last 1.x release first. " +
  "Then move the keys to context/foundation/orchestrate-policy.json (10x) or openspec/orchestrate-policy.json (OpenSpec), " +
  "remove the old file and commit the change. Nothing was written.";
export const oldRunHalt = (id, place) => `Change ${id} has an agent-smith run at ${place}. This version cannot continue it. ` +
  "Finish it with the last 1.x release. If the run has ended, archive the change. Nothing was written.";

// Only readers of finished runs accept the old folder. The new one wins when both exist.
export function runStateDir(changeDir) {
  const dirs = [STATE_DIR, OLD_STATE_DIR].map(name => path.join(changeDir, name));
  return dirs.find(dir => fs.existsSync(dir)) ?? dirs[0];
}

export const DATED_ID = /^\d{4}-\d{2}-\d{2}-/;
const dated = (name, id) => DATED_ID.test(name) && name.slice(11) === id;
export const CHAINS = [
  { id: "10x", skill: "10x-orchestrate", liveRoot: "context/changes", archiveRoot: "context/archive",
    policyFile: "context/foundation/orchestrate-policy.json", isArchiveName: dated },
  { id: "openspec", skill: "openspec-orchestrate", liveRoot: "openspec/changes", archiveRoot: "openspec/changes/archive",
    policyFile: "openspec/orchestrate-policy.json",
    isArchiveName: (name, id) => dated(name, id) || (DATED_ID.test(id) && name === id) },
];
export const DEFAULT_CHAIN = CHAINS[0].id;
export const CHAIN_IDS = CHAINS.map(({ id }) => id);
export const CHAIN_DIRS = Object.fromEntries(CHAINS.map(({ id, skill }) => [id, path.resolve(SHARED_DIR, "../skills", skill)]));
export const SKILL_DIR = CHAIN_DIRS[DEFAULT_CHAIN];

export function chainInfo(id = DEFAULT_CHAIN) {
  const info = CHAINS.find(chain => chain.id === id);
  if (!info) throw new Error(`Unknown chain ${id}.`);
  return info;
}

const present = id => fs.lstatSync(CHAIN_DIRS[id], { throwIfNoEntry: false });

// Only an absent skill is optional. A broken install must still report its policy error.
export function installedLayers() {
  return [SHARED_DIR, ...CHAIN_IDS.filter(present).map(id => CHAIN_DIRS[id])];
}

export function pluginPolicyFiles() {
  return installedLayers().map(dir => path.join(dir, "policy.json"));
}

// The merged policy may contain templates from every installed chain.
// Only entry points await imports. Downstream readers stay synchronous.
const loaded = new Map();
export async function loadChains(selected) {
  if (selected !== undefined) chainInfo(selected);
  for (const id of CHAIN_IDS) {
    if (loaded.has(id) || !present(id)) continue;
    const file = path.join(CHAIN_DIRS[id], "scripts/chain.mjs");
    loaded.set(id, await import(pathToFileURL(file)));
  }
  if (selected !== undefined) return chainModule(selected);
}

export function chainModule(id = DEFAULT_CHAIN) {
  const mod = loaded.get(id);
  if (!mod) throw new Error(`Chain ${id} is not installed. Nothing was written.`);
  return mod;
}

export function installedChains() {
  return loaded.values();
}
