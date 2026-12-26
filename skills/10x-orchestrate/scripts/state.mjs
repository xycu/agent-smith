import fs from "node:fs";
import path from "node:path";
import { hash } from "node:crypto";
import { ROOT, isObject, mtime } from "../../../shared/scripts/state.mjs";

// ---- disk readers ---------------------------------------------------------

// The id of a Progress row: its leading N.M, else the whole text without a trailing SHA or evidence suffix,
// so a suffix never changes an id.
const ROW_SUFFIX_RE = /\s+\u2014\s+(?:[0-9a-f]{7,40}|evidence:\s*\S+)$/;
function rowId(text) {
  const m = text.match(/^(\d+\.\d+)(?=\s|$)/);
  return m ? m[1] : text.replace(ROW_SUFFIX_RE, "");
}

// Per line, true when the line is a code-fence line or lies inside a fence. A fence opens on up to three spaces then
// three or more backticks or tildes (a backtick fence's info string holds no backtick) and closes on a line of the same
// character, at least as long, then blanks only. A trailing \r is ignored. An unclosed fence runs to the end of the text.
// shortcut: fences indented more than three spaces, inside block quotes or list items, and <pre> blocks are not tracked; upgrade to a Markdown parser if plans or reviews start using them.
function fencedLines(lines) {
  const out = [];
  let open = null;
  for (const raw of lines) {
    const line = raw.replace(/\r$/, "");
    if (open) {
      const c = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
      if (c && c[1][0] === open[0] && c[1].length >= open.length) open = null;
      out.push(true);
      continue;
    }
    const o = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (o && !(o[1][0] === "`" && o[2].includes("`"))) {
      open = o[1];
      out.push(true);
      continue;
    }
    out.push(false);
  }
  return out;
}

export function readPlan(file, { fingerprint = false } = {}) {
  const res = { exists: false, hasProgress: false, phases: 0, rows: 0, autoDone: 0, autoPending: 0, manualPending: [], phaseList: [], mtime: 0 };
  if (fingerprint) res.fingerprint = null;
  // A chain without a plan (OpenSpec: paths().plan is null) reads as a missing plan.
  if (typeof file !== "string" || !fs.existsSync(file)) return res;
  res.exists = true;
  res.mtime = mtime(file);
  const bytes = fs.readFileSync(file);
  if (fingerprint) res.fingerprint = hash("sha256", bytes);
  const lines = bytes.toString("utf8").split(/\r?\n/);
  const fenced = fencedLines(lines);
  const idx = lines.findIndex((line, i) => !fenced[i] && /^## Progress\s*$/.test(line));
  if (idx < 0) return res;
  res.hasProgress = true;
  let section = null;
  let cur = null;
  for (let i = idx; i < lines.length; i++) {
    if (fenced[i]) continue;
    const line = lines[i];
    if (/^## /.test(line) && !/^## Progress\s*$/.test(line)) break;
    if (/^### Phase \d+/.test(line)) {
      res.phases++;
      section = null;
      const h = line.match(/^### Phase (\d+)\s*:?\s*(.*)$/);
      cur = { n: Number(h[1]), name: h[2].trim(), auto: [], manual: [] };
      res.phaseList.push(cur);
      continue;
    }
    if (/^#### Automated/.test(line)) { section = "auto"; continue; }
    if (/^#### Manual/.test(line)) { section = "manual"; continue; }
    const m = line.match(/^- \[( |x|X)\] (.*)$/);
    if (!m) continue;
    res.rows++;
    const done = m[1] !== " ";
    if (cur) {
      const text = m[2].trim();
      cur[section === "manual" ? "manual" : "auto"].push({ id: rowId(text), text, done });
    }
    if (section === "manual") { if (!done) res.manualPending.push(m[2].trim()); }
    else if (done) res.autoDone++;
    else res.autoPending++;
  }
  return res;
}

// The findings of a review: one record per "### F<n>" block, which runs to the next "## " or "### " heading. The severity
// is the first of CRITICAL, WARNING and OBSERVATION on the block's Severity line (emoji ignored); a block that names none
// reads as a warning, so an unreadable severity is never cleaner than it is. The decision is the first run of ASCII
// letters after "**Decision**:" on that line, upper-cased ("APPLIED - abc1234" reads APPLIED, "**APPLIED**" and "`APPLIED`"
// read APPLIED, "ACCEPTED-AS-RULE: x" reads ACCEPTED), or null when the line is missing or has no letters. Both label forms,
// "**Severity**:" and "**Severity:**", are read. Nothing here judges whether a decision is true.
function readFindings(text) {
  const findings = [];
  let cur = null;
  const flush = () => {
    if (!cur) return;
    const body = cur.lines.join("\n");
    const sev = body.match(/\*\*Severity(?:\*\*|:\*\*)[^\n]*/);
    const word = sev ? sev[0].match(/CRITICAL|WARNING|OBSERVATION/i) : null;
    const dec = body.match(/\*\*Decision(?:\*\*:|:\*\*)[^A-Za-z\n]*([A-Za-z]+)/);
    findings.push({
      id: cur.id,
      severity: word ? word[0].toLowerCase() : "warning",
      decision: dec ? dec[1].toUpperCase() : null,
    });
    cur = null;
  };
  const lines = text.split("\n");
  const fenced = fencedLines(lines);
  for (const [i, line] of lines.entries()) {
    if (!fenced[i] && /^#{2,3}\s/.test(line)) {
      flush();
      const h = line.match(/^###\s+(F\d+)\b/);
      if (h) cur = { id: h[1], lines: [] };
    } else if (cur) cur.lines.push(line);
  }
  flush();
  return findings;
}

const REVIEW_BODY = /^[ \t]*(?:(?:[-+*]|\d{1,9}[.)])[ \t]+)?(?:#{2,6}(?:[ \t]|$)|\x60{3,}|~{3,}|<(?:pre|code|script|style|textarea)(?=[\s/>]|$))/i;
const REVIEW_QUOTE = /^ {0,3}>[ \t]?/;
const REVIEW_TITLE = /^ {0,3}#(?:[ \t]|$)/;
const REVIEW_BULLET = /^ {0,3}[-+*][ \t]+\S/;

// Index inline delimiters within a paragraph so multiline spans need no repeated lookahead.
function reviewInlineSpans(lines) {
  const codeEnds = new Map();
  const inlineComments = new Set();
  const nextRun = new Map();
  let commentCloses = false;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!line.trim() || REVIEW_BODY.test(line) || REVIEW_QUOTE.test(line) || REVIEW_TITLE.test(line)) {
      nextRun.clear();
      commentCloses = false;
      continue;
    }
    for (const token of [...line.matchAll(/\x60+|<!--|-->/g)].reverse()) {
      const position = `${i}:${token.index}`;
      if (token[0] === "-->") commentCloses = true;
      else if (token[0] === "<!--") {
        if (commentCloses) inlineComments.add(position);
      } else {
        const size = token[0].length;
        const end = nextRun.get(size);
        if (end) codeEnds.set(position, end);
        nextRun.set(size, { line: i, column: token.index + size });
      }
    }
    // A nonempty bullet starts a new paragraph. Its continuation lines can still close spans it opens.
    if (REVIEW_BULLET.test(line)) {
      nextRun.clear();
      commentCloses = false;
    }
  }
  return { codeEnds, inlineComments };
}

function readReviewVerdict(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const { codeEnds, inlineComments } = reviewInlineSpans(lines);
  let header = null;
  let inComment = false;
  let quoted = false;
  let codeEnd = null;
  for (const [i, line] of lines.entries()) {
    if (!inComment && !(codeEnd?.line >= i)) {
      if (REVIEW_BODY.test(line)) break;
      const quote = REVIEW_QUOTE.exec(line);
      if (quote) {
        const content = line.slice(quote[0].length);
        quoted = Boolean(content.trim()) && !REVIEW_BODY.test(content) && !REVIEW_TITLE.test(content);
        continue;
      }
      if (REVIEW_TITLE.test(line)) {
        quoted = false;
        continue;
      }
      if (!line.trim() || /^ {0,3}[-+*][ \t]+/.test(line)) quoted = false;
      if (quoted) continue;
    }
    const blockComment = /^ {0,3}<!--/.test(line) ? line.indexOf("<") : -1;
    const skip = inComment || codeEnd?.line >= i || blockComment >= 0;
    for (const token of line.matchAll(/\\[\\<\x60]|\x60+|<!--|-->/g)) {
      if (codeEnd && (codeEnd.line > i || (codeEnd.line === i && token.index < codeEnd.column))) continue;
      if (inComment) inComment = token[0] !== "-->";
      else if (token[0] === "<!--") inComment = token.index === blockComment || inlineComments.has(`${i}:${token.index}`);
      else codeEnd = codeEnds.get(`${i}:${token.index}`);
    }
    if (skip) continue;
    // A hyphen underline turns the preceding paragraph into an H2, even if it looks like a verdict line.
    if (/^ {0,3}-+[ \t]*$/.test(lines[i + 1] ?? "") && /^ {0,3}\S/.test(line)
      && !/^ {0,3}(?:#{1,6}(?:[ \t]|$)|>|(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)|(?:[-*_][ \t]*){3,}$)/.test(line)) break;
    const label = /^ {0,3}(?:[-+*][ \t]+)?\*\*Verdict(?:\*\*:|:\*\*)(.*)$/.exec(line);
    if (!label) continue;
    if (header !== null) return null;
    header = label[1];
  }
  if (header === null) return null;
  let value = header.trim().replace(/^(?:(?:\p{RGI_Emoji}|\p{Extended_Pictographic})\s*)+/v, "");
  const annotation = /\s(?:-(?=\s+\S)|\()/.exec(value);
  if (annotation) {
    const tail = value.slice(annotation.index).trim().replace(/\.$/, "");
    if (tail.startsWith("-") || completeParenthetical(tail)) value = value.slice(0, annotation.index).trimEnd();
  }
  value = value.replace(/\.$/, "");
  if (/^\[[^[\]]+\]$/.test(value)) value = value.slice(1, -1).trim();
  return /\p{L}/u.test(value) ? value.toUpperCase() : null;
}

function completeParenthetical(text) {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    if (text[i] === ")" && --depth === 0) return i === text.length - 1;
  }
  return false;
}

export function readReview(file) {
  const res = { exists: false, verdict: null, critical: 0, warnings: 0, findings: [], mtime: 0 };
  let text;
  try {
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat) return res;
    res.exists = true;
    res.mtime = stat.mtimeMs;
    if (!stat.isFile()) return { ...res, error: "expected a regular file" };
    text = fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return { ...res, exists: false, mtime: 0 };
    return { ...res, exists: true, error: error.code ?? error.message };
  }
  res.verdict = readReviewVerdict(text);
  const f = text.match(/\*\*Findings(?:\*\*:|:\*\*)[^\n]*/);
  if (f) {
    res.critical = Number((f[0].match(/(\d+)\s*critical/i) || [0, 0])[1]);
    res.warnings = Number((f[0].match(/(\d+)\s*warnings?/i) || [0, 0])[1]);
  }
  res.findings = readFindings(text);
  return res;
}

// The open-findings keys of the policy, read tolerantly: a value of the wrong shape reads as the shipped default and never
// halts, except a non-boolean `enabled`, which reads as off. The words are upper-cased to match readFindings. `onOpen` is
// "retry" only when it says so; anything else reads "halt".
const DEFAULT_CLOSED_DECISIONS = ["APPLIED", "FIXED", "ACCEPTED", "SKIPPED", "DISMISSED"];
export function openFindingsConfig(policy) {
  const c = policy?.review?.openFindings;
  if (!isObject(c)) return { enabled: true, closed: new Set(DEFAULT_CLOSED_DECISIONS), onOpen: "halt" };
  const words = Array.isArray(c.closedDecisions) && c.closedDecisions.every((w) => typeof w === "string" && w.trim() !== "")
    ? c.closedDecisions.map((w) => w.trim().toUpperCase())
    : DEFAULT_CLOSED_DECISIONS;
  return { enabled: c.enabled === true, closed: new Set(words), onOpen: c.onOpen === "retry" ? "retry" : "halt" };
}

// What is still open in a review. `aware` is false (and the caller uses the measured header counts) unless the feature is on
// and at least one finding carries a Decision line. A missing, PENDING or unknown decision is open; observations never count.
// A header count above the parsed blocks adds the difference as open (`unparsed`), so a review that lists fewer blocks than it
// claims is never read as cleaner than it says.
export function openCounts(review, policy) {
  const res = { aware: false, openCritical: 0, openWarnings: 0, applied: 0, ids: [], unparsed: 0 };
  const cfg = openFindingsConfig(policy);
  const findings = review.findings ?? [];
  if (!cfg.enabled || !findings.some((f) => f.decision !== null)) return res;
  res.aware = true;
  let parsedCritical = 0;
  let parsedWarnings = 0;
  for (const f of findings) {
    if (f.severity === "observation") continue;
    if (f.severity === "critical") parsedCritical++; else parsedWarnings++;
    if (f.decision === "APPLIED" || f.decision === "FIXED") res.applied++;
    if (f.decision !== null && cfg.closed.has(f.decision)) continue;
    res.ids.push(f.id);
    if (f.severity === "critical") res.openCritical++; else res.openWarnings++;
  }
  const extraCritical = Math.max(0, review.critical - parsedCritical);
  const extraWarnings = Math.max(0, review.warnings - parsedWarnings);
  res.openCritical += extraCritical;
  res.openWarnings += extraWarnings;
  res.unparsed = extraCritical + extraWarnings;
  return res;
}

// One plan token, normalized: trailing note, :line, leading ./ and an absolute path under the project root.
export function normalizePlanPath(raw) {
  let token = raw.trim().replace(/\s+\([^)]*\)$/, "").replace(/:\d+(-\d+)?$/, "").replace(/^\.\//, "");
  if (token.startsWith("/")) {
    for (const base of new Set([ROOT, fs.realpathSync(ROOT)])) {
      if (token === base || token.startsWith(base + "/")) { token = path.posix.relative(base, token) || "."; break; }
    }
  }
  return token;
}

// The normalized path tokens of one **File**: / **Files**: plan line (backtick tokens, else comma-split text),
// or null when the line is no such line.
export function planFileTokens(line) {
  const m = line.match(/^\*\*Files?\*\*:(.*)\r?$/);
  if (!m) return null;
  const quoted = [...m[1].matchAll(/`([^`]+)`/g)].map((x) => x[1]);
  return (quoted.length ? quoted : m[1].split(",")).map(normalizePlanPath).filter(Boolean);
}

// Paths named on the **File**: and **Files**: lines of the plan.
export function planPaths(file) {
  if (typeof file !== "string" || !fs.existsSync(file)) return [];
  const found = new Set();
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    for (const token of planFileTokens(line) ?? []) found.add(token);
  }
  return [...found].sort();
}

export const ARTIFACT_NAME = /^[A-Za-z0-9._-]+$/;

// The score block of the policy, or null when it is malformed. A malformed block turns the step off and never throws.
export function scoreConfig(policy) {
  const c = policy?.score;
  if (!isObject(c) || !isObject(policy.steps?.score)) return null;
  const posInt = (v) => Number.isSafeInteger(v) && v > 0;
  const names = (v) => Array.isArray(v) && v.length > 0 && v.every((s) => typeof s === "string" && s);
  if (typeof c.file !== "string" || !ARTIFACT_NAME.test(c.file) || /^\.+$/.test(c.file)) return null;
  if (!Number.isSafeInteger(c.schemaVersion) || !posInt(c.maxBytes) || !posInt(c.maxAttempts) || !posInt(c.maxInvalid)) return null;
  if (!isObject(c.scale) || !Number.isSafeInteger(c.scale.min) || !Number.isSafeInteger(c.scale.max) || c.scale.min > c.scale.max) return null;
  if (!isObject(c.factors) || !names(c.factors.cognitive) || !names(c.factors.execution) || !names(c.confidences)) return null;
  return c;
}
