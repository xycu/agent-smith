import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { cleanEnv } from "./helpers.mjs";
import { chains } from "./chains.mjs";

export const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../scripts/pr-comment.mjs");
export const win = process.platform === "win32";
export const dirs = [];

export function tmpDir(prefix) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix));
  dirs.push(dir);
  return dir;
}

// The fake gh. It logs argv (unit-separator format, one line per call), copies the `-F body=@file` file to
// body-<n>.txt while it still exists, and answers from <FAKE_GH_DIR>/<kind>.{out,err,code,sleep}.
// Kinds: pr-view, user, comments, post, patch.
// Without --paginate the comments call prints comments.firstpage (one page) when that file exists; without --jq it
// prints comments.nojq (raw JSON) when that file exists. Both fall back to comments.out.
export const SHIM = `#!/bin/sh
if [ -n "$EXPECTED_RUN_LOCK" ] && [ ! -s "$EXPECTED_RUN_LOCK" ]; then exit 91; fi
D="$FAKE_GH_DIR"
n=$(( $(cat "$D/count" 2>/dev/null || echo 0) + 1 ))
echo "$n" > "$D/count"
printf '%s\\037' "$@" >> "$D/calls.log"
printf '\\n' >> "$D/calls.log"
method=GET
prev=
paginate=0
jq=0
for a in "$@"; do
  case "$a" in
    --paginate) paginate=1 ;;
    --jq) jq=1 ;;
  esac
  case "$prev" in
    --method) method="$a" ;;
    -F) case "$a" in body=@*) cp "\${a#body=@}" "$D/body-$n.txt" ;; esac ;;
  esac
  prev="$a"
done
kind=other
case "$1" in
  pr) kind=pr-view ;;
  api)
    case "$method" in
      POST) kind=post ;;
      PATCH) kind=patch ;;
      *) if [ "$2" = user ]; then kind=user; else kind=comments; fi ;;
    esac ;;
esac
if [ -f "$D/$kind.sleep" ]; then exec sleep "$(cat "$D/$kind.sleep")"; fi
if [ -f "$D/$kind.err" ]; then cat "$D/$kind.err" >&2; fi
out="$D/$kind.out"
if [ "$kind" = comments ]; then
  if [ "$paginate" = 0 ] && [ -f "$D/comments.firstpage" ]; then out="$D/comments.firstpage"; fi
  if [ "$jq" = 0 ] && [ -f "$D/comments.nojq" ]; then out="$D/comments.nojq"; fi
fi
if [ -f "$out" ]; then cat "$out"; fi
code=0
if [ -f "$D/$kind.code" ]; then code=$(cat "$D/$kind.code"); fi
exit "$code"
`;

export const PR_URL = "https://github.com/acme/widgets/pull/7";
export const PR_OPEN = JSON.stringify({ number: 7, url: PR_URL, state: "OPEN", isDraft: false });

// A scratch world: project, fake bin, canned answers. `answers` maps kind to { out, err, code, sleep }.
export function world({ id = "demo", project = chains[0].makeProject({ id }), report = `# Run report: ${id}\n\nGoal: x\n`, answers = {}, withGh = true } = {}) {
  if (report !== null) {
    fs.mkdirSync(project.agentDir, { recursive: true });
    fs.writeFileSync(path.join(project.agentDir, "report.md"), report);
  }
  const bin = tmpDir("as-prc-bin-");
  const fake = tmpDir("as-prc-fake-");
  if (withGh) fs.writeFileSync(path.join(bin, "gh"), SHIM, { mode: 0o755 });
  const w = { project, bin, fake, id };
  setAnswers(w, answers);
  return w;
}

export function setAnswers(w, answers) {
  for (const [kind, a] of Object.entries(answers)) {
    for (const [ext, value] of Object.entries(a)) fs.writeFileSync(path.join(w.fake, `${kind}.${ext}`), String(value));
  }
}

export function runScript(w, args, { env = {}, cwd = w.project.root, onlyBin = false } = {}) {
  const res = spawnSync(process.execPath, [w.script ?? SCRIPT, ...args], {
    cwd,
    encoding: "utf8",
    env: {
      ...cleanEnv(),
      PATH: onlyBin ? w.bin : `${w.bin}${path.delimiter}${process.env.PATH}`,
      FAKE_GH_DIR: w.fake,
      ...env,
    },
  });
  let json = null;
  try { json = JSON.parse(res.stdout); } catch { /* leave null */ }
  return { status: res.status, json, stdout: res.stdout, stderr: res.stderr };
}

export function calls(w) {
  const file = path.join(w.fake, "calls.log");
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => l.split("\u001f").slice(0, -1));
}

export function assertSkip(res, pattern) {
  assert.equal(res.status, 0, res.stderr);
  assert.ok(res.json, `no JSON: ${res.stdout}`);
  assert.equal(res.json.action, "skipped");
  assert.equal(res.json.posted, false);
  assert.match(res.json.reason, pattern);
  assert.equal(res.json.url, null);
  assert.equal(res.json.match, null);
}

// ---- Phase 2: create or update -----------------------------------------------------

export const COMMENT_URL = `${PR_URL}#issuecomment-99`;
export const markerOf = (id) => `<!-- orchestrate:pr-report change=${id} -->`;
export const postable = { "pr-view": { out: PR_OPEN }, user: { out: "bot\n" }, post: { out: `${COMMENT_URL}\n` }, patch: { out: `${COMMENT_URL}\n` } };

export function postWorld({ id = "demo", project, report, comments = [], answers = {} } = {}) {
  return world({
    id,
    project,
    report,
    answers: { ...postable, comments: { out: comments.length ? `${comments.join("\n")}\n` : "" }, ...answers },
  });
}
export const methodsOf = (w) => calls(w).filter((a) => a.includes("--method")).map((a) => a[a.indexOf("--method") + 1]);
export function capturedBody(w) {
  const files = fs.readdirSync(w.fake).filter((f) => /^body-\d+\.txt$/.test(f));
  assert.equal(files.length, 1, `expected one captured body, got ${files}`);
  return fs.readFileSync(path.join(w.fake, files[0]), "utf8");
}

export const TRUNCATED = /\n\nReport truncated: (\d+) characters omitted\.$/;

// ---- live, opt-in (run by a human with GH_LIVE=1) -----------------------------------

export const live = process.env.GH_LIVE === "1";
