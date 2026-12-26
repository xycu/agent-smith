// Standalone isolation-policy projection and immutable run identity, without router entrypoint imports.
import fs from "node:fs";
import path from "node:path";

import { CHAINS, DEFAULT_CHAIN, OLD_POLICY_FILE, OLD_POLICY_HALT, OLD_STATE_DIR, STATE_DIR, chainInfo, pluginPolicyFiles } from "./chains.mjs";

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

export function readPolicyObject(file) {
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!isObject(value)) throw new Error(`${file} must hold a JSON object`);
  return value;
}

// A file in place of a parent folder (ENOTDIR) means that nothing is there.
function present(file) {
  try { return fs.lstatSync(file, { throwIfNoEntry: false }) !== undefined; } catch (error) {
    if (error.code === "ENOTDIR") return false;
    throw error;
  }
}

// Where version 1 kept the live state of a change, relative to the project root, for every chain.
export const oldRunFiles = (id) => CHAINS.flatMap(({ liveRoot }) =>
  ["meta.json", "run.jsonl"].map((name) => `${liveRoot}/${id}/${OLD_STATE_DIR}/${name}`));

// The first of those files under `root`, or null. One that cannot be read counts too.
export function oldRunAt(root, id) {
  const found = oldRunFiles(id).map((file) => path.join(root, file)).find((file) => {
    try { return present(file); } catch { return true; }
  });
  return found ?? null;
}

// The policy file of the selected chain under `root`, which may be absent. The file of version 1 stops the caller.
export function projectPolicyFile(root, chain) {
  if (chain === undefined) throw new TypeError("projectPolicyFile needs a chain");
  if (present(path.join(root, OLD_POLICY_FILE))) throw new Error(OLD_POLICY_HALT);
  return path.join(root, chainInfo(chain).policyFile);
}

export function readIsolationPolicy(root, chain, projectPolicy) {
  const override = projectPolicyFile(root, chain);
  const policies = pluginPolicyFiles().map(readPolicyObject);
  if (projectPolicy !== undefined) policies.push(projectPolicy);
  else if (present(override)) policies.push(readPolicyObject(override));
  let isolation;
  for (const policy of policies) {
    if (!Object.hasOwn(policy, "isolation")) continue;
    const over = policy.isolation;
    isolation = isObject(over) && (isolation === null || typeof isolation === "object") && !Array.isArray(isolation)
      ? { ...isolation, ...over } : over;
  }
  return isolation;
}

export const isolationEnabled = (config) => isObject(config) && config.require === true;

function branchPrefix(config) {
  const prefix = Object.hasOwn(config, "branchPrefix") ? config.branchPrefix : "orchestrate/";
  if (typeof prefix !== "string" || !prefix.trim()) {
    throw new Error("isolation.branchPrefix must be a non-blank string when isolation is required");
  }
  return prefix;
}

export function integrationBranch(config, g) {
  const branch = config.integrationBranch ?? null;
  if (branch === null) return null;
  const label = "isolation.integrationBranch";
  if (typeof branch !== "string" || !branch.trim()) {
    throw new Error(`${label} must be null or a non-blank branch name`);
  }
  const result = g(["check-ref-format", `refs/heads/${branch}`]);
  if (result.status !== 0) {
    throw new Error(`${label} is invalid: ${result.timedOut ? "Git ref validation timed out" : JSON.stringify(branch)}`);
  }
  return branch;
}

function validBranch(branch, g) {
  if (typeof branch !== "string" || !branch || branch.startsWith("-")) throw new Error(`Invalid run branch ${JSON.stringify(branch)}`);
  const result = g(["check-ref-format", `refs/heads/${branch}`]);
  if (result.status !== 0 || result.timedOut || result.missing) {
    throw new Error(`Invalid run branch ${JSON.stringify(branch)}: ${result.timedOut ? "Git timed out" : result.stderr?.trim() || "Git ref validation failed"}`);
  }
}

export function runBranchName(config, id, g) {
  const branch = `${branchPrefix(config)}${id}`;
  validBranch(branch, g);
  return branch;
}

export function runBranch(config, id, g) {
  const branch = `${branchPrefix(config)}${id}`;
  validateRunBranch(config, id, branch, g);
  return branch;
}

// shortcut: the name cannot tell `<id>-baseline` from a change called `<id>-baseline`; both are accepted.
const BASELINE_SUFFIX = "-baseline";

export function validateRunBranch(config, id, branch, g, saved = false) {
  const prefix = branchPrefix(config);
  validBranch(`${prefix}${id}`, g);
  validBranch(branch, g);
  const defaults = Array.isArray(config.defaultBranches) ? config.defaultBranches : [];
  const remote = g(["symbolic-ref", "-q", "--short", "refs/remotes/origin/HEAD"]);
  if (remote.timedOut || remote.missing || ![0, 1].includes(remote.status)) throw new Error("Cannot read the remote default branch");
  const remoteDefault = remote.status === 0 ? remote.stdout.trim().replace(/^origin\//, "") : "";
  if (defaults.includes(branch) || (remoteDefault && remoteDefault === branch)) {
    throw new Error(`Branch ${branch} is a default branch; run isolation needs a run branch of its own`);
  }
  if (!branch.startsWith(prefix)) {
    throw new Error(`Branch ${branch} does not start with ${prefix}; run isolation needs the configured branch ${prefix}${id}`);
  }
  const own = `${prefix}${id}`;
  if (saved ? !branch.startsWith(own) : branch !== own && branch !== `${own}${BASELINE_SUFFIX}`) {
    const owner = branch.slice(prefix.length);
    const accepted = saved ? "" : ` (accepted here: ${own} and ${own}${BASELINE_SUFFIX})`;
    const error = new Error(`Branch ${branch} belongs to change ${owner}, not to change ${id}${accepted}. Leave that run's worktree and run prepare-run.mjs ${id} from the original project root, or resume change ${owner} there`);
    error.otherChange = true;
    throw error;
  }
  return branch;
}

export function readRunIdentity(changeDir) {
  const file = path.join(changeDir, STATE_DIR, "meta.json");
  let meta;
  try { meta = readPolicyObject(file); } catch (error) {
    if (error.code === "ENOENT") return null;
    throw new Error(`Cannot read saved run identity at ${file}: ${error.message}`);
  }
  return ["id", "chain", "isolated", "branch"].some((key) => Object.hasOwn(meta, key)) ? meta : null;
}

export function validateRunIdentity(meta, config, id, chain, branch, g) {
  if (meta.isolated !== true || meta.id !== id || (meta.chain ?? DEFAULT_CHAIN) !== chain || typeof meta.branch !== "string") {
    throw new Error(`Saved run identity does not match isolated ${chain} change ${id}; resume the original recorded run ${meta.branch ?? "(branch unavailable)"}`);
  }
  try { validateRunBranch(config, id, meta.branch, g, true); } catch (error) {
    if (error.otherChange) throw error;
    throw new Error(`${error.message}. Restore isolation.branchPrefix to match the recorded branch ${meta.branch} and resume its original worktree`);
  }
  if (branch !== null && meta.branch !== branch) {
    throw new Error(`This run started on branch ${meta.branch} and HEAD is on ${branch}; resume it on ${meta.branch}`);
  }
  return meta.branch;
}
