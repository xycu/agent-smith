const BOLD_KEYWORD = /\*\*(MUST NOT|MUST|SHOULD NOT|SHOULD|MAY)\*\*/g;
const BARE_KEYWORD = /\b(MUST|SHOULD|MAY|SHALL|REQUIRED|RECOMMENDED|OPTIONAL)\b/;

// Returns a list of problems for one rule line. Empty when the line is valid.
export function ruleProblems(line) {
  const problems = [];
  const given = line.indexOf("**GIVEN**");
  const when = line.indexOf("**WHEN**");
  const then = line.indexOf("**THEN**");
  if (given < 0) problems.push("missing **GIVEN**");
  if (when < 0) problems.push("missing **WHEN**");
  if (then < 0) problems.push("missing **THEN**");
  if (given >= 0 && when >= 0 && then >= 0 && !(given < when && when < then)) {
    problems.push("GIVEN, WHEN, THEN out of order");
  }
  const keywords = [...line.matchAll(BOLD_KEYWORD)];
  if (keywords.length === 0) problems.push("no bold keyword");
  if (keywords.length > 1) problems.push(`${keywords.length} bold keywords, expected 1`);
  if (keywords.length === 1 && then >= 0 && keywords[0].index < then) problems.push("keyword before THEN");
  const bare = line.replace(/\*\*[^*]+\*\*/g, " ").match(BARE_KEYWORD);
  if (bare) problems.push(`unbolded keyword ${bare[1]}`);
  return problems;
}

const BARE_BANNED = /\b(SHALL|REQUIRED|RECOMMENDED|OPTIONAL)\b/;

// Prose lines (no **GIVEN**) carry no bold keyword and no banned upper-case keyword.
export function proseProblems(line) {
  const problems = [];
  if ([...line.matchAll(BOLD_KEYWORD)].length) problems.push("bold keyword outside a rule");
  const banned = line.match(BARE_BANNED);
  if (banned) problems.push(`banned keyword ${banned[1]}`);
  return problems;
}

export function lineProblems(lines) {
  const found = [];
  lines.forEach((line, i) => {
    const problems = line.includes("**GIVEN**") ? ruleProblems(line) : proseProblems(line);
    if (problems.length) found.push(`line ${i + 1}: ${problems.join("; ")}: ${line.slice(0, 80)}`);
  });
  return found;
}
