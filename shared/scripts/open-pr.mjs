#!/usr/bin/env node
// Pushes the run branch of an isolated run and opens its pull request, or leaves the open one updated by the push.
// The orchestrator runs it from the run root at the end of every run. The router never calls it (ADR-017).
// It never merges, never reviews, never force-pushes, never deletes a branch, worktree or ref and never writes git config.
// Prints exactly one JSON object and exits 0 for every runtime outcome; exit 2 is for usage errors only.
// Plain node: built-ins and standalone helpers only; no router module.
import { chainInfo, CHAIN_IDS, DEFAULT_CHAIN, OLD_STATE_DIR, STATE_DIR, loadChains, oldRunHalt } from "./chains.mjs";
import fs from "node:fs";
import path from "node:path";
import {
  ID_RE, DEFAULT_TIMEOUT_MS, GH_HOST, firstLine, spawn, runGh, ghFailure, checkReportArg, capBody, withTempDir, isEntryPoint, withPublicationLock, PublicationSuspended,
} from "./pr-common.mjs";
import { readIsolationPolicy, isolationEnabled, runBranch, oldRunAt, readRunIdentity, validateRunIdentity } from "./run-identity.mjs";
import { gitOperationProblem } from "./git-operation.mjs";

const USAGE = "usage: node open-pr.mjs <change-id> [--chain 10x|openspec] [--report <path>] [--remote <name>] [--base <branch>] [--draft] [--timeout-ms <n>]";
const REMOTE_RE = /^[A-Za-z0-9._][A-Za-z0-9._-]*$/;
const BRANCH_RE = /^[A-Za-z0-9._][A-Za-z0-9._/-]*$/;
const GIT_TIMEOUT_MS = 120000;
const BRANCH_PREFIX = "orchestrate/";
const TITLE_CAP = 256;
const COMMIT_MESSAGE = (id) => `chore(${id}): final run state`;

class UsageError extends Error {}

// The co-author trailer of policy.coAuthor, or null when it is off or invalid; never a failure. A copy of the rule of
// coAuthorProblem and coAuthorTrailer in state.mjs, since this script imports no router module (coauthor.test.mjs checks parity).
export function coAuthorLine(policy) {
  const c = policy?.coAuthor;
  if (c === null || typeof c !== "object" || Array.isArray(c)) return null;
  const ok = (v) => typeof v === "string" && v.trim() !== "" && !/[\r\n<>]/.test(v);
  return ok(c.name) && ok(c.email) ? `Co-Authored-By: ${c.name.trim()} <${c.email.trim()}>` : null;
}

// coAuthor of the plugin policy.json and the project override of the chain, merged as the router's deepMerge does: an override
// object is merged into the default object, any other override value (null included) replaces it.
// An unreadable file or bad JSON counts as no key.
function readCoAuthor(chain) {
  const read = (file) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; } };
  const plugin = read(path.resolve(import.meta.dirname, "../policy.json"));
  const override = read(chainInfo(chain).policyFile);
  const plain = (o) => o !== null && typeof o === "object" && !Array.isArray(o);
  const has = (o) => plain(o) && Object.hasOwn(o, "coAuthor");
  const base = has(plugin) ? plugin.coAuthor : null;
  if (!has(override)) return coAuthorLine({ coAuthor: base });
  const over = override.coAuthor;
  return coAuthorLine({ coAuthor: plain(over) && plain(base) ? { ...base, ...over } : over });
}

function parseArgs(argv) {
  const opts = { id: null, chain: DEFAULT_CHAIN, report: null, remote: "origin", base: null, draft: false, timeoutMs: DEFAULT_TIMEOUT_MS };
  const valued = new Set(["--chain", "--report", "--remote", "--base", "--timeout-ms"]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (valued.has(a)) {
      const value = argv[++i];
      if (value === undefined) throw new UsageError(`${a} needs a value`);
      if (a === "--chain") {
        if (!CHAIN_IDS.includes(value)) throw new UsageError("--chain must be 10x or openspec");
        opts.chain = value;
      } else if (a === "--report") {
        opts.report = value;
      } else if (a === "--remote") {
        if (!REMOTE_RE.test(value)) throw new UsageError("--remote must be a remote name");
        opts.remote = value;
      } else if (a === "--base") {
        if (!BRANCH_RE.test(value) || value.includes("..") || value.endsWith("/")) throw new UsageError("--base must be a branch name");
        opts.base = value;
      } else if (/^\d+$/.test(value) && Number(value) > 0) {
        opts.timeoutMs = Number(value);
      } else {
        throw new UsageError("--timeout-ms must be a positive integer");
      }
    } else if (a === "--draft") {
      opts.draft = true;
    } else if (a.startsWith("-")) {
      throw new UsageError(`unknown flag ${a}`);
    } else if (opts.id === null) {
      opts.id = a;
    } else {
      throw new UsageError(`unexpected argument ${a}`);
    }
  }
  if (opts.id === null) throw new UsageError("missing <change-id>");
  if (!ID_RE.test(opts.id)) throw new UsageError("<change-id> must match ^[a-z0-9][a-z0-9-]{0,99}$");
  if (opts.report !== null) {
    try {
      checkReportArg(opts.report);
    } catch (e) {
      throw new UsageError(e.message);
    }
  }
  return opts;
}

// The hook-running commit and push use isolation.gitTimeoutMs when it is a positive integer.
const gitTimeoutOf = (config) => (Number.isInteger(config?.gitTimeoutMs) && config.gitTimeoutMs > 0 ? config.gitTimeoutMs : GIT_TIMEOUT_MS);

function runGit(args, { input, encoding, timeout = GIT_TIMEOUT_MS } = {}) {
  return spawn("git", args, timeout, { ...process.env, GIT_TERMINAL_PROMPT: "0" }, input, encoding);
}

const gitOut = (args) => {
  const res = runGit(args);
  return res.status === 0 ? res.stdout.trim() : null;
};

function gitError(res, fallback) {
  if (res.timedOut) return "git timed out";
  if (res.missing) return "git is not installed";
  return firstLine(res.stderr) || firstLine(res.stdout) || `${fallback} exited ${res.status}`;
}

function result(fields) {
  return {
    pushed: false,
    committed: null,
    commit: null,
    commitError: null,
    swept: null,
    branch: null,
    remote: null,
    base: null,
    pr: { action: "skipped", url: null, state: null, reason: null },
    reason: null,
    manual: null,
    ...fields,
  };
}

const prSkip = (reason, extra = {}) => ({ action: "skipped", url: null, state: null, reason, ...extra });

// Guard the configured or recorded identity in a linked worktree, before any writes.
function checkIsolated(opts) {
  const inside = gitOut(["rev-parse", "--is-inside-work-tree"]);
  if (inside !== "true") return { skip: "run is not isolated: not a git work tree" };
  const dirs = gitOut(["rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir"]);
  const [gitDir, commonDir] = (dirs ?? "").split("\n");
  if (!gitDir || !commonDir) return { skip: "run is not isolated: git directories unreadable" };
  const real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
  if (real(gitDir) === real(commonDir)) return { skip: "run is not isolated: this is the main checkout, not a linked worktree" };
  const branch = gitOut(["symbolic-ref", "-q", "--short", "HEAD"]);
  if (!branch) return { skip: "run is not isolated: HEAD is detached" };
  let expected = null;
  let config;
  try {
    config = readIsolationPolicy(process.cwd(), opts.chain);
    if (!isolationEnabled(config)) return { skip: "run is not isolated: isolation.require is not true", branch };
    const meta = readRunIdentity(changeDir(opts));
    if (meta) {
      expected = meta.branch;
      validateRunIdentity(meta, config, opts.id, opts.chain, branch, runGit);
    } else {
      expected = runBranch(config, opts.id, runGit);
      if (branch !== expected) return { skip: `run is not isolated: HEAD is on ${branch}, not ${expected}`, branch, expected };
    }
    if (remoteHeadBranch(opts.remote, true) === branch) throw new Error(`Branch ${branch} is the default branch of ${opts.remote}`);
  } catch (error) {
    return { skip: `run is not isolated: ${firstLine(error.message, 1000)}`, branch, expected };
  }
  const top = gitOut(["rev-parse", "--show-toplevel"]);
  if (!top) return { skip: "run is not isolated: worktree root is unreadable", branch, expected };
  return { branch, top, config };
}

// owner/repo of a github.com remote url (https, ssh or scp form), else null.
export function parseRepo(url) {
  const s = String(url ?? "").trim();
  const patterns = [
    /^https:\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/,
    /^ssh:\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/,
    /^(?:[^@/]+@)?([^/:]+):([^/]+)\/([^/]+?)(?:\.git)?\/?$/,
  ];
  for (const re of patterns) {
    const m = re.exec(s);
    if (!m) continue;
    if (m[1].toLowerCase() !== GH_HOST) return null;
    if (!/^[A-Za-z0-9_.-]+$/.test(m[2]) || !/^[A-Za-z0-9_.-]+$/.test(m[3])) return null;
    return `${m[2]}/${m[3]}`;
  }
  return null;
}

function remoteHeadBranch(remote, strict = false) {
  const result = runGit(["symbolic-ref", "-q", `refs/remotes/${remote}/HEAD`]);
  if (strict && ![0, 1].includes(result.status)) throw new Error(`Cannot read the default branch of ${remote}: ${gitError(result, "git symbolic-ref")}`);
  const ref = result.status === 0 ? result.stdout.trim() : null;
  const prefix = `refs/remotes/${remote}/`;
  return ref && ref.startsWith(prefix) ? ref.slice(prefix.length) : null;
}

function parseComparisonCount(text) {
  if (!/^\d+$/.test(text ?? "")) return null;
  const count = Number(text);
  return Number.isSafeInteger(count) ? count : null;
}

function comparisonCount(ref) {
  return parseComparisonCount(gitOut(["rev-list", "--count", `${ref}..HEAD`]));
}

// Remote refs that are ancestors of HEAD, each with the number of commits between it and HEAD.
// One for-each-ref call: --merged HEAD keeps the ancestors, %(ahead-behind:HEAD) counts them (git 2.41 and later;
// an ancestor is "0 <count>"). An older git rejects the field, so the counts then come from one rev-list per ancestor.
function ancestorCounts(prefix) {
  const res = runGit(["for-each-ref", "--merged", "HEAD", "--format=%(refname) %(ahead-behind:HEAD)", prefix]);
  if (res.status === 0) {
    return res.stdout.split("\n").filter(Boolean).map((line) => {
      const [ref, ahead, behind] = line.split(" ");
      return { ref, count: ahead === "0" ? parseComparisonCount(behind) : null };
    });
  }
  const refs = (gitOut(["for-each-ref", "--merged", "HEAD", "--format=%(refname)", prefix]) ?? "").split("\n").filter(Boolean);
  return refs.map((ref) => ({ ref, count: comparisonCount(ref) }));
}

function automaticBase(name, branch, config, defaultBranch) {
  if (typeof name !== "string" || !name || name === "HEAD" || name === branch
    || name.startsWith("-") || name.startsWith(BRANCH_PREFIX) || name.startsWith(`${OLD_STATE_DIR}/`)) return false;
  const prefix = config.branchPrefix ?? BRANCH_PREFIX;
  if (name.startsWith(prefix)) {
    if (prefix.endsWith("/") || prefix.endsWith("-")) return false;
    // Check only the first character because saved run branches can have suffixes after the change id.
    const possibleRun = ID_RE.test(name.charAt(prefix.length));
    const knownDefault = name === defaultBranch || (Array.isArray(config.defaultBranches) && config.defaultBranches.includes(name));
    if (possibleRun && !knownDefault) return false;
  }
  return runGit(["check-ref-format", `refs/heads/${name}`]).status === 0;
}

function nearestBase(ancestors, prefix, branch, config, head) {
  const defaults = head === null && Array.isArray(config.defaultBranches) ? config.defaultBranches : [];
  let best = null;
  for (const { ref, count } of ancestors.sort((a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0))) {
    const name = ref.slice(prefix.length);
    if (count === null || !automaticBase(name, branch, config, head)) continue;
    const index = defaults.indexOf(name);
    const priority = index === -1 ? Infinity : index;
    if (!best || count < best.count || (count === best.count && priority < best.priority)) {
      best = { name, count, priority };
    }
  }
  return best;
}

function resolveBase(opts, branch, repo, config) {
  if (opts.base) return { base: opts.base };
  const head = remoteHeadBranch(opts.remote);
  const prefix = `refs/remotes/${opts.remote}/`;
  const ancestors = ancestorCounts(prefix);
  const nearest = nearestBase(ancestors, prefix, branch, config, head);
  if (nearest?.name === head) return { base: head };
  if (automaticBase(head, branch, config, head)) {
    if (!nearest) return { base: head };
    const ref = `${prefix}${head}`;
    const ancestor = ancestors.find((candidate) => candidate.ref === ref);
    let count = ancestor?.count ?? null;
    // Verify an off-ancestry ref literally, since revision lookup can fall through to other namespaces.
    if (!ancestor && runGit(["show-ref", "--verify", "--quiet", ref]).status === 0) count = comparisonCount(ref);
    if (count !== null && count <= nearest.count) return { base: head };
  }
  if (nearest) return { base: nearest.name };
  if (repo) {
    const res = runGh(["repo", "view", repo, "--json", "defaultBranchRef", "--jq", ".defaultBranchRef.name"], opts.timeoutMs);
    const name = res.status === 0 ? res.stdout.trim() : "";
    if (automaticBase(name, branch, config, name)) return { base: name };
  }
  return { skip: "base branch not found: pass --base <branch>" };
}

function countAhead(remote, base) {
  for (const ref of [`refs/remotes/${remote}/${base}`, `refs/heads/${base}`]) {
    if (runGit(["rev-parse", "-q", "--verify", `${ref}^{commit}`]).status !== 0) continue;
    const count = Number(gitOut(["rev-list", "--count", `${ref}..HEAD`]));
    if (Number.isInteger(count)) return { count, ref };
  }
  return { skip: `base branch ${base} not found on ${remote} or locally` };
}

// Paths `git add -A` stages, read from `git status --porcelain -z -uall` (paths relative to the top level):
// every entry whose worktree column is not blank, untracked files included. Entries staged before the script ran
// and unchanged since have a blank worktree column, so they are not listed.
export function pathsToStage(porcelainZ) {
  const fields = String(porcelainZ ?? "").split("\0");
  const paths = [];
  for (let i = 0; i < fields.length; i++) {
    const entry = fields[i];
    if (entry.length < 4) continue;
    const x = entry[0];
    const y = entry[1];
    const file = entry.slice(3);
    const renamed = "RC".includes(x) || "RC".includes(y);
    const orig = renamed ? fields[++i] : null;
    if (y === " ") continue;
    paths.push(file);
    if (orig && "RC".includes(y)) paths.push(orig);
  }
  return paths;
}

// Unstages only the given paths (top-level relative, matched literally), so entries staged before the script ran stay staged.
function unstage(paths) {
  if (paths.length === 0) return;
  const input = paths.map((p) => `:(top,literal)${p}`).join("\0");
  runGit(["reset", "-q", "--pathspec-from-file=-", "--pathspec-file-nul"], { input });
}

// Names of environment and key files (ADR-017, Amendment 4). A check of names only, never of contents.
const SECRET_NAME_RE = /^(?:\.env(?:\..*)?|.*\.(?:pem|key)|id_(?:rsa|ed25519).*)$/is;
const SECRET_TEMPLATE_RE = /^\.env\.(?:example|sample|template)$/i;
const secretFiles = (files) => files.filter((file) => {
  const name = path.posix.basename(file);
  return SECRET_NAME_RE.test(name) && !SECRET_TEMPLATE_RE.test(name);
});
const secretReason = (files) => `possible secret files: ${files.join(", ")}`;

// Secret file names among the files the commits to be pushed add, a file deleted again included. Without a remote base
// ref the push publishes every commit the remote does not have. --no-renames and -c show a file that got its name by a
// rename or in a merge commit; the other two --no- flags keep the user's git config from hiding a path.
function committedSecrets(remote, ref) {
  const range = ref?.startsWith("refs/remotes/") ? [`${ref}..HEAD`] : ["HEAD", "--not", `--remotes=${remote}`];
  const log = runGit(["log", "-c", "--diff-filter=A", "--name-only", "--no-renames", "--no-relative", "--no-show-signature", "-z", "--format=", ...range]);
  if (log.status !== 0) return { error: gitError(log, "git log") };
  return { files: secretFiles(log.stdout.split("\0")) };
}

// The result fields that refuse the push, or null when no file name looks like a secret. `manual` never holds a push command.
function secretStop(remote, ref, leftovers = []) {
  const found = committedSecrets(remote, ref);
  const files = [...new Set([...leftovers, ...(found.files ?? [])])].sort();
  if (files.length > 0) {
    return {
      reason: secretReason(files),
      pr: prSkip("not pushed"),
      manual: "keep uncommitted files out with .gitignore, take committed ones out of every commit of the branch (deleting them in a new commit is not enough), then run the script again",
    };
  }
  if (!found.error) return null;
  return { reason: `secret file check failed: ${found.error}`, pr: prSkip("not pushed"), manual: "fix the git error, then run the script again" };
}

// Commits what the worktree holds after the router's last write, unless a new file has a secret name.
// On failure it unstages only what its own add staged.
function commitLeftovers(id, chain, timeout) {
  const operation = gitOperationProblem((args) => runGit(args, { encoding: "buffer" }));
  if (operation) return { committed: false, error: operation };
  const status = runGit(["status", "--porcelain", "-z", "--untracked-files=all", "--no-renames"]);
  if (status.status !== 0) return { committed: false, error: gitError(status, "git status") };
  if (status.stdout === "") return { committed: null };
  const newFiles = status.stdout.split("\0").filter((entry) => /^(?:\?\?|A.|.A) /.test(entry)).map((entry) => entry.slice(3));
  const secrets = secretFiles(newFiles);
  if (secrets.length > 0) return { committed: false, error: secretReason(secrets), secrets };
  const added = pathsToStage(status.stdout);
  const add = runGit(["add", "-A"]);
  if (add.status !== 0) {
    unstage(added);
    return { committed: false, error: gitError(add, "git add") };
  }
  const trailer = readCoAuthor(chain);
  const commit = runGit(["commit", "-q", "-m", COMMIT_MESSAGE(id), ...(trailer ? ["--trailer", trailer] : [])], { timeout });
  if (commit.status !== 0) {
    unstage(added);
    return { committed: false, error: gitError(commit, "git commit") };
  }
  return { committed: true, commit: gitOut(["rev-parse", "HEAD"]) };
}

// The files of the leftover commit outside the change folder, sorted, top-level relative; null when the list cannot be
// read. Never a failure: the script still pushes. Both the live change folder and the --report folder count as inside,
// because a staged archive move (a failed chore(archive) commit) leaves paths under both.
function sweptOf(opts, top) {
  const shown = runGit(["show", "--name-only", "--no-renames", "-z", "--format=", "HEAD"]);
  if (shown.status !== 0) return null;
  const real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
  const inside = [changeDir({ ...opts, report: null }), changeDir(opts)]
    .map((dir) => path.relative(real(top), real(dir)).split(path.sep).join("/") + "/");
  return shown.stdout.split("\0").filter(Boolean).filter((name) => !inside.some((i) => name.startsWith(i))).sort();
}

function changeDir(opts) {
  if (opts.report !== null) return path.dirname(path.dirname(path.resolve(opts.report)));
  return path.join(chainInfo(opts.chain).liveRoot, opts.id);
}

function reportPath(opts) {
  return opts.report ?? path.join(changeDir(opts), STATE_DIR, "report.md");
}

function readFile(file) {
  try {
    if (fs.statSync(file).isFile()) return fs.readFileSync(file, "utf8");
  } catch { /* unreadable */ }
  return null;
}

// title: of the frontmatter of change.md, else the id. OpenSpec changes have no change.md.
export function titleFor(id, text) {
  if (typeof text === "string") {
    const lines = text.split(/\r?\n/);
    if (lines[0] === "---") {
      for (const line of lines.slice(1)) {
        if (line === "---") break;
        const m = /^title:\s*(.*)$/.exec(line);
        if (m) {
          const title = m[1].trim().replace(/^(["'])(.*)\1$/, "$2").replace(/[\u0000-\u001f\u007f]/g, " ").trim();
          if (title !== "") return title.slice(0, TITLE_CAP);
        }
      }
    }
  }
  return id;
}

// Highest first. A copy of TYPES in tools/commit-lint.mjs, in rank order (open-pr.test.mjs checks parity).
const TYPE_RANK = ["feat", "fix", "perf", "revert", "refactor", "build", "ci", "test", "docs", "chore"];
const SUBJECT_RE = new RegExp(`^(${TYPE_RANK.join("|")})(?:\\([^()\\s]*\\))?(!)?: \\S`);

// Squash merging makes the pull request title the commit subject on main (ADR-008, Amendment 2): `<type>(<id>): <title>`,
// where type is the highest-ranked Conventional Commit type among the subjects, chore when none parses. A "!" is taken
// from the highest-ranked subject only (the first one on a tie). Merge, Revert "..." and free-text subjects are ignored.
export function prTitleFor(id, text, subjects) {
  let best = null;
  for (const subject of subjects ?? []) {
    const m = SUBJECT_RE.exec(subject);
    if (m && (best === null || TYPE_RANK.indexOf(m[1]) < TYPE_RANK.indexOf(best.type))) best = { type: m[1], bang: m[2] ?? "" };
  }
  // The whole title stays within TITLE_CAP (GitHub's limit), not only the description.
  return `${best?.type ?? "chore"}(${id})${best?.bang ?? ""}: ${titleFor(id, text)}`.slice(0, TITLE_CAP);
}

export function markerFor(id) {
  return `<!-- orchestrate:pr change=${id} -->`;
}

// Marker line, blank line, the report lines before its first table row, mentions neutralized, capped like pr-comment.mjs.
export function buildBody(id, reportText, reportFile) {
  let head;
  if (typeof reportText === "string" && reportText.split(/\r?\n/)[0] === `# Run report: ${id}`) {
    const lines = reportText.split(/\r?\n/);
    const table = lines.findIndex((l) => l.trimStart().startsWith("|"));
    head = (table < 0 ? lines : lines.slice(0, table)).join("\n").trimEnd();
  } else {
    head = `Run report not found: ${reportFile}`;
  }
  return capBody(`${markerFor(id)}\n\n${head}\n`);
}

function openPullRequest(opts, branch, base, repo, ref) {
  const list = runGh(["pr", "list", "--repo", repo, "--head", branch, "--state", "all", "--json", "number,url,state,isCrossRepository"], opts.timeoutMs);
  if (list.status !== 0 || list.missing || list.timedOut) return prSkip(ghFailure(list, "gh pr list"));
  let parsed = null;
  try { parsed = JSON.parse(list.stdout); } catch { /* parsed stays null */ }
  if (!Array.isArray(parsed) || parsed.some((p) => !p || typeof p.url !== "string" || typeof p.state !== "string")) {
    return prSkip("unexpected gh output");
  }
  // `gh pr list --head` matches the branch name only, so pull requests from forks with the same branch name come back too.
  const prs = parsed.filter((p) => p.isCrossRepository !== true);
  const open = prs.find((p) => p.state === "OPEN");
  if (open) return { action: "existing", url: open.url, state: "OPEN", reason: null };
  if (prs.length > 0) {
    return prSkip(`pull request is ${prs[0].state}`, { url: prs[0].url, state: prs[0].state });
  }
  const changeText = readFile(path.join(changeDir(opts), "change.md"));
  const log = runGit(["log", "--format=%s", `${ref}..HEAD`]);
  // If git log fails the title stays untyped and the title check flags it; this never fails the script.
  const title = log.status === 0 ? prTitleFor(opts.id, changeText, log.stdout.split("\n")) : titleFor(opts.id, changeText);
  const file = reportPath(opts);
  const body = buildBody(opts.id, readFile(file), file);
  return withTempDir("as-opr-", (dir) => {
    const bodyFile = path.join(dir, "body.md");
    fs.writeFileSync(bodyFile, body);
    const args = ["pr", "create", "--repo", repo, "--head", branch, "--base", base, "--title", title, "--body-file", bodyFile];
    if (opts.draft) args.push("--draft");
    const res = runGh(args, opts.timeoutMs);
    if (res.status !== 0 || res.missing || res.timedOut) return prSkip(ghFailure(res, "gh pr create"));
    const url = res.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).pop() ?? "";
    if (!/^https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/\d+/.test(url)) return prSkip("gh pr create failed: unexpected gh output");
    return { action: "created", url, state: "OPEN", reason: null };
  });
}

const shellQuote = (value) => `'${String(value).replaceAll("'", "'\\''")}'`;

function manualPr(repo, branch, base) {
  return repo && base ? `gh pr create --repo ${shellQuote(repo)} --head ${shellQuote(branch)} --base ${shellQuote(base)} --fill` : null;
}

function manualFor(top, remote, branch, base, repo) {
  const push = `git -C ${shellQuote(top)} push ${shellQuote(remote)} ${shellQuote(`refs/heads/${branch}:refs/heads/${branch}`)}`;
  const create = manualPr(repo, branch, base);
  return create ? `${push} && ${create}` : push;
}

function run(opts) {
  const guard = checkIsolated(opts);
  if (guard.skip) {
    return result({
      branch: guard.branch ?? null,
      reason: guard.skip,
      pr: prSkip(guard.skip),
      manual: typeof guard.expected === "string" ? `run the script from the run worktree on ${guard.expected}; restore isolation.branchPrefix if it conflicts with the recorded branch` : "run the script from the original run worktree after resolving the isolation diagnostic",
    });
  }
  const { branch, top, config } = guard;
  const base0 = { branch, remote: opts.remote };
  const url = gitOut(["remote", "get-url", opts.remote]);
  if (url === null) {
    const reason = `no remote ${opts.remote}`;
    return result({ ...base0, reason, pr: prSkip(reason), manual: `git -C ${shellQuote(top)} remote add ${shellQuote(opts.remote)} '<url>', then run the script again` });
  }
  const repo = parseRepo(url);
  const resolved = resolveBase(opts, branch, repo, config);
  if (resolved.skip) {
    return result({ ...base0, reason: resolved.skip, pr: prSkip(resolved.skip), manual: manualFor(top, opts.remote, branch, null, repo), ...secretStop(opts.remote, null) });
  }
  const base = resolved.base;
  const ahead = countAhead(opts.remote, base);
  if (ahead.skip) {
    return result({ ...base0, base, reason: ahead.skip, pr: prSkip(ahead.skip), manual: manualFor(top, opts.remote, branch, base, repo), ...secretStop(opts.remote, null) });
  }
  if (ahead.count === 0) {
    const reason = "no commits on the run branch";
    return result({ ...base0, base, reason, pr: prSkip(reason), manual: `nothing to push: no commit beyond ${base}` });
  }
  const left = commitLeftovers(opts.id, opts.chain, gitTimeoutOf(config));
  const committed = {
    committed: left.committed, commit: left.commit ?? null, commitError: left.error ?? null,
    swept: left.committed === true ? sweptOf(opts, top) : null,
  };
  const stop = secretStop(opts.remote, ahead.ref, left.secrets);
  if (stop) return result({ ...base0, ...committed, base, ...stop });
  const push = runGit(["push", opts.remote, `refs/heads/${branch}:refs/heads/${branch}`], { timeout: gitTimeoutOf(config) });
  if (push.status !== 0) {
    const reason = `push failed: ${gitError(push, "git push")}`;
    return result({ ...base0, ...committed, base, reason, pr: prSkip("not pushed"), manual: manualFor(top, opts.remote, branch, base, repo) });
  }
  const pushed = { ...base0, ...committed, base, pushed: true };
  if (!repo) {
    return result({ ...pushed, pr: prSkip(`remote ${opts.remote} is not a github.com repository`) });
  }
  const pr = openPullRequest(opts, branch, base, repo, ahead.ref);
  // A MERGED or CLOSED pull request is a decision a human made: no manual command reopens it.
  return result({ ...pushed, pr, manual: pr.action === "skipped" && pr.state === null ? manualPr(repo, branch, base) : null });
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    process.stderr.write(`${e.message}\n${USAGE}\n`);
    process.exitCode = 2;
    return;
  }
  let out;
  try {
    await loadChains(opts.chain);
    const old = oldRunAt(process.cwd(), opts.id);
    const reason = old && oldRunHalt(opts.id, old);
    out = old ? result({ reason, pr: prSkip(reason) }) : withPublicationLock(opts.id, () => run(opts));
  } catch (e) {
    const suspended = e instanceof PublicationSuspended;
    const reason = suspended ? e.message : `internal error: ${firstLine(e?.message) || "unknown"}`;
    out = result({ reason, pr: prSkip(reason), manual: suspended ? null : "run the script by hand from the run root" });
  }
  process.stdout.write(`${JSON.stringify(out)}\n`);
}

if (isEntryPoint(import.meta.url)) await main();
