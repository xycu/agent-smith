import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { claudeEnv, cleanupAll, pluginName, scratch, gitInit, git, gitEnv } from "./helpers.mjs";

after(cleanupAll);
const root = fileURLToPath(new URL("../../", import.meta.url));
const script = path.join(root, "shared/scripts/step-guard.mjs");
const hooks = JSON.parse(fs.readFileSync(path.join(root, "hooks/hooks.json"), "utf8"));
const pluginPlaceholder = "$" + "{CLAUDE_PLUGIN_ROOT}";
const stepAgent = `${pluginName}:step`;
const payload = (command, extra = {}) => ({
  hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: "test-step", agent_type: stepAgent,
  tool_input: { command }, ...extra,
});
function invoke(input, executable = script, options = {}) {
  const result = spawnSync(process.execPath, [executable], {
    input: typeof input === "string" || Buffer.isBuffer(input) ? input : JSON.stringify(input),
    encoding: "utf8", timeout: 5000, ...options,
  });
  assert.equal(result.error, undefined, result.error?.message);
  return { ...result, decision: result.stdout ? JSON.parse(result.stdout).hookSpecificOutput : null };
}
function denied(command, reason = /orchestrator|preserv|forbidden/i) {
  const result = invoke(payload(command));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.deepEqual(Object.keys(result.decision).sort(), ["hookEventName", "permissionDecision", "permissionDecisionReason"]);
  assert.equal(result.decision.hookEventName, "PreToolUse");
  assert.equal(result.decision.permissionDecision, "deny", command);
  assert.match(result.decision.permissionDecisionReason, reason);
}
function neutral(input) {
  const result = invoke(input);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "", "pass-through never grants permission");
  assert.equal(result.stderr, "");
}

function failedClosed(input, reason = /failed closed/) {
  const result = invoke(input);
  assert.equal(result.status, 2, result.stdout);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /failed closed/);
  assert.match(result.stderr, reason);
}

test("shipped hook uses synchronous Bash shell-form Node, bounded timeout and fail-closed handling", () => {
  // No `args`: Codex ignores the field and would start a bare `node` that fails on the payload (ADR-024).
  const command = (file) => ({ type: "command", command: `node "${pluginPlaceholder}/shared/scripts/${file}"`,
    timeout: 5, async: false, onFailure: "block" });
  const lifecycle = [{ hooks: [command("claude-hook.mjs")] }];
  const capture = { ...command("claude-capture-hook.mjs"), timeout: 3, onFailure: "continue" };
  const captureAgent = { matcher: "Agent", hooks: [capture] };
  assert.deepEqual(hooks.hooks, {
    PreToolUse: [{ matcher: "Bash", hooks: [command("step-guard.mjs")] }, captureAgent],
    SessionStart: [{ matcher: "startup", hooks: [command("claude-hook.mjs")] }],
    SubagentStart: lifecycle, SubagentStop: [...lifecycle, { hooks: [capture] }], Stop: lifecycle,
    PostToolUse: [captureAgent],
  });
});

test("direct Git discard, hook bypass, unique-ref deletion and publication forms are denied", () => {
  for (const command of [
    "git push", "git push origin HEAD", "git push --force-with-lease", "git push -f",
    'git -C "project with spaces" -c color.ui=false push origin HEAD',
    "git --git-dir=.git push", "git --work-tree . push",
    "git reset --hard", "git reset --hard=HEAD~1", "git reset -q --hard HEAD",
    "git checkout -- change.md", "git checkout HEAD change.md", "git checkout change.md",
    "git restore change.md", "git restore --worktree change.md", "git restore --staged change.md",
    "git restore -S change.md", "git restore --staged --worktree change.md",
    "git clean -fd", "git clean -xdf", "git stash drop", "git stash clear",
    "git commit --no-verify -m fix", "git commit -n -m fix", "git commit -an -m fix",
    "git merge --no-verify branch",
    "git branch -D unique", "git branch --delete unique", "git tag -d unique",
    "git update-ref -d refs/heads/unique", "git worktree remove scratch", "git worktree prune",
    "git update-ref refs/orchestrate/run/failed-1 HEAD", "git update-ref refs/agent-smith/run/failed-1 HEAD",
    "gh pr create", "gh pr comment 1 --body hello", "gh pr merge 1", "gh repo delete",
    "node shared/scripts/open-pr.mjs demo",
    "node -- shared/scripts/pr-comment.mjs demo",
    "node skills/10x-orchestrate/scripts/pr-comment.mjs demo",
    'node "/plugin with spaces/shared/scripts/open-pr.mjs" demo',
    "/plugin/shared/scripts/open-pr.mjs demo",
  ]) denied(command);
});

test("Git option values cannot masquerade as safety flags or hide hook bypass", () => {
  for (const command of [
    "git clean -e --dry-run -fd", "git clean --exclude -n -fd",
    "git clean -en -fd", "git clean -e-n -fd", "git clean --exclude=-n -fd",
    "git clean -n --no-dry-run -fd", "git clean --dry-run --no-dry-run -fd",
    "git commit -m -- --no-verify", "git commit --message -- --no-verify",
    "git commit --trailer -- --no-verify", "git commit --pathspec-from-file -- --no-verify",
    'git commit -nm"fix: retained"', 'git commit -m"fix: retained" --no-verify',
  ]) denied(command);
  for (const command of [
    'git commit -m"fix: retain work"', 'git commit -am"fix: retain work"',
    'git commit -m"--no-verify"', "git commit -Fnotes.txt", "git commit -Ssigning-key -m fix",
    "git commit --trailer --no-verify -m fix", "git commit -m -- -- tracked-file",
    "git clean -ne pattern -fd", "git clean -e pattern -nfd", "git clean --exclude -n --dry-run -fd",
    "git clean --no-dry-run -nfd", "git clean -n --exclude --no-dry-run -fd",
  ]) neutral(payload(command));
});

test("recursive shell deletion variants are denied using inert payloads only", () => {
  for (const command of [
    "rm -rf scratch", "rm -r scratch", "rm -R scratch", "rm --recursive scratch", // Never execute.
    "rm -f -r scratch", "rm -fr scratch", "rm scratch -R", // Never execute.
    'find "scratch directory" -depth -type f -delete', // Never execute.
  ]) denied(command);
});

test("literal quotes, escapes and supported shell separators retain command positions", () => {
  for (const command of [
    '"git" "push" origin HEAD', "'git' 'restore' '--staged' 'file with spaces'",
    'cd "run root" && git push origin HEAD', "git status; git clean -fd", "git diff || git stash clear",
    "git log | gh pr create", "git status\nnode '/plugin with spaces/pr-comment.mjs' demo",
    "g'i't pu\\sh", "git \\\npush", "echo safe & git push", "echo safe # harmless comment\n git push",
  ]) denied(command);
  for (const command of [
    "git status", "git log --oneline", "git diff", "git add -- change.md",
    'git commit -m "fix(demo): preserve data"', 'git commit -am "fix(demo): safe"',
    'git commit -m "--no-verify"', "git clean -nfd", "git clean --dry-run -fd",
    "git stash list", "git stash show", "git branch --list",
    "rm -- -rf", "rm -f inspected-file", "rm inspected-file", "unlink inspected-file", "rmdir empty-directory",
    'printf "%s\\n" "git push; gh pr create"', "echo 'git restore --staged file'",
    'echo "node /plugin/open-pr.mjs demo"', "cat open-pr.mjs", "git diff -- --no-verify",
    'cd "run root" && git status && git commit -m "fix: safe"', "echo safe # git push",
  ]) neutral(payload(command));
});

const heredocGuidance = /Heredoc.*Write tool/i;

test("heredocs distinguish literal text routes from executable or unresolved recipients", () => {
  const prose = 'it doesn\'t matter if a "quote remains open\nrm -rf build';
  for (const command of [
    "cat<<EOF\n" + prose + "\nEOF",
    "cat << 'EOF' >notes.txt\n" + prose + "\nEOF\n",
    "1>notes.txt cat 0<<EOF\n" + prose + "\nEOF\n",
    "cat <<EOF >/dev/null\n" + prose + "\nEOF\n",
    'cat <<EOF >"notes$"\n' + prose + "\nEOF\n",
    'cat <<"EOF" >>"more notes.txt" # a comment\n' + prose + "\nEOF\n",
    'cat <<EOF >\\\n>"more notes.txt"\n' + prose + "\nEOF\n",
    "false |\\\n| cat <<EOF\n" + prose + "\nEOF\n",
    "cat <<EOF | tee -a notes.txt\n" + prose + "\nEOF\n",
    "cat <<EOF | # pipeline continues after the heredoc\n" + prose + "\nEOF\ntee notes.txt",
    "cat <<A | tee <<B notes.txt\nfirst\nA\nsecond\nB\n",
    "note() if true; then :; fi\ncat <<'EOF'\nliteral text\nEOF\n",
    "if${suffix}\ncat <<'EOF'\nliteral text\nEOF\n",
  ]) neutral(payload(command));
  for (const command of [
    "bash <<'EOF'\n" + prose + "\nEOF",
    "node <<'EOF'\n" + prose + "\nEOF",
    "cat <<EOF | tee notes.txt | sh\n" + prose + "\nEOF",
    "cat <<EOF | # pipeline continues after the heredoc\n" + prose + "\nEOF\nsh",
    'cat <<EOF >"$destination"\n' + prose + "\nEOF",
    "cat <<EOF 2>&1\n" + prose + "\nEOF",
    "cat 3<<EOF\n" + prose + "\nEOF",
    "cat <<EOF > >(tee notes.txt)\n" + prose + "\nEOF",
    "if true; then\ncat <<EOF\n" + prose + "\nEOF\nfi",
    "time -p {\ncat <<'EOF'\nliteral text\nEOF\n}",
    "! {\ncat <<'EOF'\nliteral text\nEOF\n}",
    "coproc WRITER {\ncat <<'EOF'\nliteral text\nEOF\n}",
    "if true; then if true; then true; fi\ncat <<'EOF'\nliteral text\nEOF\nfi",
    "note() if true; then\ncat <<'EOF'\nliteral text\nEOF\nfi",
    "{ { :; }; cat <<'EOF'\nliteral text\nEOF\n}",
    "(case x in x) :;; esac; cat <<'EOF'\nliteral text\nEOF\n)",
    "((cat <<'EOF'\nliteral text\nEOF\n) )",
  ]) denied(command, heredocGuidance);
  for (const destination of ["/dev/fd/1", "/dev/stdout", "/dev/tcp/example.invalid/1", "/dev/udp/example.invalid/1"]) {
    denied(`cat <<EOF >${destination}\nliteral text\nEOF\n`, /Heredoc.*literal files.*Write tool/i);
  }
  denied("cat <<EOF | tee -a /dev/fd/1\nliteral text\nEOF", /Heredoc.*literal files.*Write tool/i);
  denied("cat <<EOF\n" + prose + "\nEOF\ngit push");
  denied("git push; cat <<EOF\n" + prose + "\nEOF");
});

test("heredoc delimiters and body escapes follow their lexical context", () => {
  for (const command of [
    "cat <<-EOF\n\tfirst\n\tEOF\n",
    "cat <<-'EOF'\n\tEOF \n\tmore text\n\tEOF\n",
    "cat <<EOF\nEOF \n\tEOF\nmore text\nEOF",
    "cat <<EOF\nfirst\nEO\\\nF\n",
    "cat <<EOF\nfirst\nEOF\\\n",
    "cat <\\\n<EO\\\nF\\\n >notes.txt\nfirst\nEOF\n",
    'cat << "EO\\\nF"\\\n # trailing comment\nfirst\nEOF',
    "cat <<EOF\nliteral \\$(echo hi) \\$HOME \\\x60echo hi\\\x60 and $.\nEOF",
    "cat <<EOF\nliteral \\$\\\n(name)\nEOF",
    "cat <<'EOF'\n$(echo hi) $((1+2)) $HOME \x60echo hi\x60\nEOF",
    'echo "<<EOF" \'<<EOF\' \\<\\<EOF # <<IGNORED',
    'echo "$(printf \'<<EOF\')"',
    'echo "$(if case x in x) printf %s "<<EOF";; esac; then :; fi)"',
    'echo "\x60printf \'<<EOF\'\x60"',
    "echo $((1<<2)); ((1<<2))",
    "cat <<< 'literal <<EOF'",
  ]) neutral(payload(command));
  for (const body of ["$(echo hi)", "$HOME", "\x60echo hi\x60", "$((1+2))", "$\\\n(echo hi)", "\\\\$(echo hi)"]) {
    denied("cat <<EOF\n" + body + "\nEOF", /active expansion.*quote.*Write tool/i);
  }
  for (const command of [
    "cat <<EOF\nmissing terminator",
    "cat <<-EOF\n EOF\n",
    "cat <<EOF\nEOF \n",
    "cat <<EOF\nEO\\\\\nF\n",
    "cat <<EOF\nEO\\\n",
    "cat <<EOF\nfirst\n",
    'cat <<E"OF"\nfirst\nEOF\n',
  ]) {
    const result = invoke(payload(command));
    assert.equal(result.status, 2, command);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /heredoc.*Write tool/i);
  }
});

test("only an entire separate git commit message operand can capture a literal heredoc", () => {
  const capture = (body) => '"$(cat <<\'EOF\'\n' + body + "EOF\n)\"";
  const message = capture('fix: an apostrophe isn\'t a "quote\ngit push\n');
  for (const command of [
    "git commit -m " + message,
    "git commit -m " + message.replace("$(", "$\\\n("),
    "git commit -m " + message.replace("cat", "ca\\\nt").replace(')"', ')\\\n"'),
    "git commit -m " + capture(""),
    "git commit -m " + capture("--no-verify\n"),
    "git commit -m " + message + " -m " + capture("second paragraph\n"),
    "git commit -a -m " + message + " -- tracked-file",
  ]) neutral(payload(command));
  denied("git commit --no-verify -m " + message);
  denied("git commit -m " + capture("") + " --no-verify");
  denied("git commit -m " + message + " && gh --version");
  for (const command of [
    "echo " + message,
    "echo " + capture("literal text\n").replace("$(", "$\\\n("),
    'echo "$((cat <<\'EOF\'\nliteral text\nEOF\n) )"',
    "git commit --trailer -m " + message,
    "git commit -m " + message + ' --author "$author" -m ' + message,
    "git >notes.txt commit -m " + message,
    "git commit -- -m " + message,
    "git commit -m" + message,
    "git commit -m " + message + "suffix",
    'git commit -m "$(cat <<\'EOF\'\nmessage\nEOF\necho extra\n)"',
    "echo $(cat <<'EOF'\nmessage\nEOF\n)",
  ]) denied(command, heredocGuidance);
});

test("orchestrator and unrelated agents pass through, including publication script calls", () => {
  for (const extra of [
    { agent_id: undefined, agent_type: undefined }, { agent_id: undefined },
    { agent_type: "general-purpose" }, { agent_type: `${pluginName}:score` }, { agent_type: `other-${pluginName}:step` },
  ]) neutral(payload("node /plugin/open-pr.mjs demo && gh pr create", extra));
});

test("interpreter command strings and unknown helpers are outside the documented command subset", () => {
  for (const command of ["bash -c 'git push'", "custom-helper"]) neutral(payload(command));
});

const directly = /directly/;

test("command shapes: assignment prefix", () => {
  for (const command of ["X=1 git push", "GH_TOKEN=x gh api repos/o/r", "TMPDIR=/x rm -rf build"]) denied(command); // Never execute.
  neutral(payload("X=1 git status"));
});

test("command shapes: subshell and group", () => {
  for (const command of [
    "(git push)", "(cd sub && git reset --hard)", "{ rm -rf build; }", // Never execute.
    'git add -A && git commit -m "x" && (git push || true)', "function f { git push; }", "f() { git push; }",
  ]) denied(command);
  for (const command of ["(cd sub && git status)", "{ ls; }"]) neutral(payload(command));
});

test("command shapes: reserved words", () => {
  for (const command of [
    "if [ -d build ]; then rm -rf build; fi", 'for d in a b; do rm -rf "$d"; done', // Never execute.
    "while ! git push; do sleep 1; done", "! git push",
  ]) denied(command);
  for (const command of ["if [ -d build ]; then ls build; fi", 'for d in a b; do echo "$d"; done']) neutral(payload(command));
});

test("command shapes: substitutions", () => {
  for (const command of [
    "PR_URL=$(gh pr create --fill)", "echo \x60git push\x60", 'git commit -m "fix \x60git push\x60"',
    'echo "$(git push)"', 'echo "$(echo "$(git push)")"', "cat <(git push)",
  ]) denied(command);
  for (const command of [
    "PR=$(git rev-parse HEAD)", 'echo "$(date +%s)"', "echo $((1+2))", "echo \x60date\x60", "echo '$(git push)'",
    'echo "\\$(git push)"',
  ]) neutral(payload(command));
  for (const command of ["echo $(git push", "echo \x60git push"]) failedClosed(payload(command));
});

test("command shapes: glued redirects", () => {
  for (const command of ["git push>/dev/null", "2>/dev/null git push", "git push 2>&1", ">out git push", "<in git push"]) denied(command);
  for (const command of ["git status>out.txt", "git commit -m x 2>&1", "git status >git", "echo x >push"]) neutral(payload(command));
});

test("command shapes: wrappers", () => {
  for (const command of [
    "env git push", "command git push", "exec git push", "nohup git push", "time git reset --hard",
    "timeout 60 git push", "nice -n 5 git push", "nice -5 git push", "sudo rm -rf x", "sudo -u root env git push", // Never execute.
    "env -i PATH=/bin git push", "env - git push", "xargs -n1 git push", "/usr/bin/env git push",
  ]) denied(command);
  for (const command of ["env -S 'git push'", "env --split-string='git push'", "sudo -s 'git push'", "sudo -i git push"]) {
    denied(command, directly);
  }
  denied("env ".repeat(9) + "git push", /nested wrappers.*directly/);
  for (const command of [
    "command -v gh", "env FOO=1 git status", "env - git status", "timeout 60 git status", "sudo -l", "xargs echo", "exec 3>&1",
    "env ".repeat(8) + "git status",
  ]) neutral(payload(command));
});

test("command shapes: xargs", () => {
  for (const command of ["find . -name '*.tmp' | xargs rm -rf", "xargs -I{} rm -rf {}", "printf x | xargs -0 git push"]) denied(command); // Never execute.
  neutral(payload("find . -name '*.tmp' | xargs ls"));
});

test("command shapes: find -exec", () => {
  for (const command of ["find build -exec rm -rf {} +", "find . -exec git push \\;", "find . -execdir env git push \\;"]) denied(command); // Never execute.
  for (const command of ["find . -name '*.tmp' -exec ls {} +", "find . -exec echo {} \\;"]) neutral(payload(command));
});

test("git options: abbreviations", () => {
  for (const command of [
    "git commit --no-verif -m x", "git commit --no-v -m x", "git merge --no-verif b",
    "git reset --har", "git reset --ha HEAD~1", "git branch --delet old", "git update-ref --del refs/heads/x",
    "rm --recursiv build", "rm --r build", // Never execute.
    "git switch --di main", "git branch --fo main HEAD~3",
    "git clean --exc -n -fd", "git clean --no-d -fd", "git commit --mess -- --no-verify",
    "git branch --d old", "git tag --d v1", "git rm --f src", "git checkout-index --f -a", // Never execute.
  ]) denied(command);
  for (const command of [
    "git reset --soft HEAD~1", "git branch --list", "rm --force inspected-file", "git switch --detach HEAD",
    "git clean --exc pattern -n -fd", "git clean --dry -d", "git clean --d", "git commit --mess x -m y", "git diff --no-ver",
    "git tag -a v1 --mess x", "git tag --fi notes v1",
  ]) neutral(payload(command));
});

test("git options: discarding verbs", () => {
  for (const command of [
    "git reset --merge", "git reset --keep HEAD~1",
    "git switch -f main", "git switch --discard-changes main", "git switch -C main origin/main",
    "git branch -f main HEAD~3", "git branch -M old new", "git branch -C old new", "git tag -f v1 HEAD~1",
    "git rm -rf src", "git checkout-index -f -a", "git read-tree --reset -u HEAD", // Never execute.
    "git update-ref --stdin", "git send-pack origin HEAD", "git http-push https://example.invalid/r HEAD",
  ]) denied(command);
  for (const command of [
    "git switch feature", "git switch -c new", "git reset --mixed HEAD", "git branch -m old new",
    "git branch -c a b", "git branch -a -v", "git tag -l", 'git tag -a v1 -m"fix deploy"', "git rm file",
    "git checkout-index -a", "git read-tree HEAD", "git update-ref refs/preserve/x HEAD",
  ]) neutral(payload(command));
});

test("git options: global options", () => {
  for (const command of [
    "git --exec-path /x push", "git --super-prefix p/ push", "git --attr-source HEAD push",
    "git -c core.hooksPath=/dev/null commit -m x", "git -c core.HooksPath=/x commit -m x",
    "git --config-env core.hooksPath=ENV commit -m x", "git --config-env=core.hooksPath=ENV commit -m x",
  ]) denied(command);
  for (const command of [
    "git -C sub status", "git -c color.ui=false status", "git -c core.editor=vi commit -m x",
    "git --config-env=core.pager=ENV status", "git --exec-path /x status",
  ]) neutral(payload(command));
});

test("git options: search patterns", () => {
  for (const command of ['git log -S "--no-verify"', 'git log --grep "--no-verify"', "git grep -e --no-verify"]) {
    neutral(payload(command));
  }
});

test("command shapes: ANSI-C and locale quoting", () => {
  for (const command of [
    "$'git' push", '$"git" push', "echo $'\\'' ; git push #'", "echo \"$(echo $'\\'')\" ; git push ; echo \"')\"",
    "echo $$'\\' ; git push #'",
  ]) denied(command); // Never execute.
  for (const command of [
    "$'git' status", "echo $'it\\'s'", "echo $$'\\'", "git commit -m $'subject\\n\\nbody'", "echo \"$(echo $'it\\'s')\"",
    "echo \"$'x'\"", "echo $'$(git push)'", "cat > out.txt <<'EOF'\nstray $'x\nEOF\n",
    // The substitution-end finder and the heredoc lexer read $$ the same way.
    "echo \"$(echo $$'\\')\"", "cat > out.txt <<'EOF'\nx\nEOF\necho $$'\\'",
  ]) neutral(payload(command));
  denied("cat > $'out.txt' <<'EOF'\nbody\nEOF\n", /heredoc/i);
});

test("command shapes: nesting stays inside the hook timeout", () => {
  for (const command of ["$(".repeat(30 * 1024), "$(".repeat(20 * 1024) + ")".repeat(20 * 1024), "$(true)".repeat(8 * 1024)]) {
    const started = Date.now();
    const result = invoke(payload(command));
    assert.ok(Date.now() - started < 5000);
    assert.ok(result.status === 2 || result.status === 0, result.stderr);
  }
});

test("malformed guarded events deny and malformed JSON, oversized input and quote errors fail closed", () => {
  for (const extra of [
    { tool_input: undefined }, { tool_input: { command: 4 } }, { tool_input: { command: "" } },
    { tool_name: "Other" }, { hook_event_name: "PostToolUse" }, { agent_id: "" }, { agent_id: 4 },
  ]) assert.equal(invoke(payload("git status", extra)).decision?.permissionDecision, "deny");
  for (const input of [
    "{", "null", "[]", JSON.stringify(payload("x".repeat(65536))),
    JSON.stringify(payload("git 'unterminated")), JSON.stringify(payload("git \\")),
  ]) failedClosed(input);
});

const hookByteCap = 64 * 1024;
const oversizedCommand = "x".repeat(hookByteCap);
const oversizedCommandField = '"tool_input":' + JSON.stringify({ command: oversizedCommand });
const oversized = (...members) => "{" + [oversizedCommandField, ...members].join(",") + "}";
const stepType = `"agent_type":"${pluginName}:step"`;
const stepId = '"agent_id":"step"';
const sizeDiagnostic = /exceeds 64 KiB/;

test("hook byte cap applies only to guarded steps even with a present invalid ID", () => {
  for (const extra of [
    { agent_id: undefined, agent_type: undefined },
    { agent_id: undefined },
    { agent_type: "general-purpose" },
  ]) neutral(payload(oversizedCommand, extra));
  for (const extra of [{}, { agent_id: null }]) {
    failedClosed(payload(oversizedCommand, extra), sizeDiagnostic);
  }

  const guarded = JSON.stringify(payload("git push"));
  const atLimit = guarded + " ".repeat(hookByteCap - Buffer.byteLength(guarded));
  assert.equal(Buffer.byteLength(atLimit), hookByteCap);
  const result = invoke(atLimit);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.equal(result.decision?.permissionDecision, "deny");
  assert.match(result.decision.permissionDecisionReason, /orchestrator/i);
  failedClosed(atLimit + " ", sizeDiagnostic);
});

test("hook overflow uses decoded top-level identity and the last supplied type", () => {
  failedClosed(oversized(stepType, stepId), sizeDiagnostic);
  neutral(oversized(
    '"nested":{' + stepType + "," + stepId + "}",
    '"text":' + JSON.stringify("{" + stepType + "," + stepId + "}")
  ));
  neutral(oversized(stepType, stepId, '"agent_type":"general-purpose"'));
  neutral(oversized(stepType, stepId, `"agent_type":{"value":"${pluginName}:step"}`));
  failedClosed(oversized('"agent_type":"general-purpose"', stepId, stepType), sizeDiagnostic);

  const longKey = JSON.stringify("agent_type" + oversizedCommand);
  const longType = JSON.stringify(stepAgent + oversizedCommand);
  neutral(oversized(longKey + `:"${pluginName}:step"`, stepId));
  neutral(oversized('"agent_type":' + longType, stepId));
  failedClosed(oversized('"agent_type":' + longType, stepId, stepType), sizeDiagnostic);
});

test("hook overflow handoff preserves UTF-8 and decoded key escapes at 64 KiB", () => {
  const commandStart = '{"tool_input":{"command":"';
  const padding = (beforeSplit) => "x".repeat(hookByteCap - Buffer.byteLength(commandStart + beforeSplit));
  const multibyte = commandStart + padding("x") + '€"},' + stepType + "," + stepId + "}";
  assert.equal(Buffer.from(multibyte)[hookByteCap - 1], 0xe2);
  failedClosed(multibyte, sizeDiagnostic);

  const keyStart = '"},"agent_\\u00';
  const escaped = commandStart + padding(keyStart) + keyStart + `74ype":"${pluginName}:\\u0073tep","agent_\\u0069d":"step"}`;
  assert.equal(escaped.slice(hookByteCap, hookByteCap + 2), "74");
  failedClosed(escaped, sizeDiagnostic);

  // An invalid continuation inside this command becomes replacement text, as on the Buffer path.
  const invalidUtf8 = Buffer.from(multibyte);
  invalidUtf8[hookByteCap] = 0x78;
  failedClosed(invalidUtf8, sizeDiagnostic);
});

test("hook overflow validates ignored values, trailing bytes, and 64 open containers", () => {
  const nonStep = oversized('"agent_type":"general-purpose"', stepId);
  neutral(nonStep);
  neutral(oversized('"metadata":[null,true,false,0,-0,12,-1.25e+42,3E-9,{}]'));
  for (const input of [
    nonStep + "false", "\uFEFF" + nonStep, nonStep.slice(0, -3),
    nonStep.slice(0, -1) + ',"bad":[true,]}',
    nonStep.slice(0, -1) + ',"bad":01}',
    nonStep.slice(0, -1) + ',"bad":1.e2}',
    nonStep.slice(0, -1) + ',"bad":"\\u00ZZ"}',
    nonStep.slice(0, -1) + ',"bad":"\\v"}',
    "[" + nonStep + "]",
  ]) failedClosed(input, /Invalid JSON/);

  const nested = (arrayDepth) => oversized('"metadata":' + "[".repeat(arrayDepth) + "{}" + "]".repeat(arrayDepth));
  neutral(nested(62));
  failedClosed(nested(63), /64 nested JSON containers/);
});

// Claude Code spawns `command` directly when `args` is set and otherwise hands it to a shell with the root in the environment.
// Codex (0.169.0 to 0.179.0) has no `args` field, replaces the placeholder in the text and always uses a shell.
const hostInvocations = {
  claude: ({ command, args }, plugin) => args
    ? [command, args.map((value) => value.replaceAll(pluginPlaceholder, plugin))] : ["/bin/sh", ["-c", command]],
  codex: ({ command }, plugin) => ["/bin/sh", ["-c", command.replaceAll(pluginPlaceholder, plugin)]],
};

test("every shipped hook starts on Claude Code and Codex from a plugin path with spaces", () => {
  const p = scratch();
  const plugin = path.join(p.root, "plugin with spaces ' $ literal");
  const scripts = path.join(plugin, "shared/scripts");
  fs.mkdirSync(scripts, { recursive: true });
  for (const file of fs.readdirSync(path.dirname(script))) {
    if (file.endsWith(".mjs")) fs.copyFileSync(path.join(path.dirname(script), file), path.join(scripts, file));
  }
  // The hooks read the manifest and the SessionStart receipt hashes the hook config and agent.
  for (const file of [".claude-plugin/plugin.json", "hooks/hooks.json", "agents/step.md"]) {
    fs.mkdirSync(path.dirname(path.join(plugin, file)), { recursive: true });
    fs.copyFileSync(path.join(root, file), path.join(plugin, file));
  }
  const env = { ...process.env, CLAUDE_PLUGIN_ROOT: plugin };
  for (const name of Object.keys(env)) if (name.startsWith("AGENT_SMITH_")) delete env[name];
  for (const [host, invocation] of Object.entries(hostInvocations)) {
    const start = (hook, input, bound = {}) => spawnSync(...invocation(hook, plugin),
      { cwd: p.root, env: { ...env, ...bound }, input: JSON.stringify(input), encoding: "utf8", timeout: 5000 });
    for (const [event, groups] of Object.entries(hooks.hooks)) {
      for (const hook of groups.flatMap((group) => group.hooks)) {
        const result = start(hook, { session_id: "native", hook_event_name: event, cwd: p.root, source: "startup",
          tool_name: "Bash", tool_input: { command: "git push" } });
        assert.deepEqual([result.status, result.stdout, result.stderr], [0, "", ""], `${host} ${event}: ${hook.command}`);
      }
    }
    // Unbound hooks are silent, so a bound session proves that the lifecycle script itself ran.
    const bound = start(hooks.hooks.SessionStart[0].hooks[0], { session_id: "bound", agent_type: stepAgent,
      hook_event_name: "SessionStart", source: "startup", cwd: p.root },
    { [claudeEnv.session]: "bound", [claudeEnv.agent]: stepAgent });
    assert.equal(bound.status, 0, bound.stderr);
    assert.match(bound.stderr, /^orchestrate-hook \{"session":"bound","event":"SessionStart"/, host);
    const guard = hooks.hooks.PreToolUse[0].hooks[0];
    const denial = start(guard, payload("git push"));
    assert.equal(denial.status, 0, denial.stderr);
    assert.equal(JSON.parse(denial.stdout).hookSpecificOutput.permissionDecision, "deny", host);
    fs.renameSync(path.join(scripts, "step-guard.mjs"), path.join(scripts, "moved.mjs"));
    assert.notEqual(start(guard, payload("git push")).status, 0, `${host}: a guard that cannot start must fail for onFailure to block`);
    fs.renameSync(path.join(scripts, "moved.mjs"), path.join(scripts, "step-guard.mjs"));
  }
});

test("the Codex manifest loads the same skills and no hooks, so an outdated hook approval cannot stop a Codex turn", () => {
  const manifest = (dir) => JSON.parse(fs.readFileSync(path.join(root, dir, "plugin.json"), "utf8"));
  const codex = manifest(".codex-plugin");
  const { name, skills } = manifest(".claude-plugin");
  assert.deepEqual({ name: codex.name, skills: codex.skills }, { name, skills });
  // A missing `hooks` key makes Codex fall back to hooks/hooks.json.
  assert.deepEqual(codex.hooks, {});
});

test("distinct HEAD, index and working-copy versions survive denied staged restore before a recording executable", () => {
  const p = scratch();
  gitInit(p);
  const file = path.join(p.root, "unique.txt");
  fs.writeFileSync(file, "HEAD version\n");
  git(p, ["add", "--", "unique.txt"]);
  git(p, ["commit", "-qm", "test: HEAD version"]);
  fs.writeFileSync(file, "staged-only version\n");
  git(p, ["add", "--", "unique.txt"]);
  fs.writeFileSync(file, "working-copy version\n");
  const bin = path.join(p.root, "bin");
  const calls = path.join(p.root, "calls");
  fs.mkdirSync(bin);
  for (const name of ["git", "node"]) {
    fs.writeFileSync(path.join(bin, name), '#!/bin/sh\nprintf "%s\\n" "$*" >> "$STEP_GUARD_CALLS"\n', { mode: 0o755 });
  }
  const options = { cwd: p.root, env: { ...gitEnv(p), PATH: bin + path.delimiter + process.env.PATH, STEP_GUARD_CALLS: calls } };
  function guarded(command, extra = {}) {
    const result = invoke(payload(command, extra), script, options);
    if (result.status === 0 && result.decision?.permissionDecision !== "deny") {
      const executed = spawnSync("/bin/sh", ["-c", command], { ...options, encoding: "utf8", timeout: 5000 });
      assert.equal(executed.status, 0, executed.stderr);
    }
  }
  guarded("git restore --staged unique.txt");
  guarded("node /plugin/open-pr.mjs demo");
  guarded("X=1 git restore --staged unique.txt");
  guarded("(git push)");
  assert.equal(fs.existsSync(calls), false, "denied calls reach no recording executable");
  assert.equal(git(p, ["show", "HEAD:unique.txt"]), "HEAD version");
  assert.equal(git(p, ["show", ":unique.txt"]), "staged-only version");
  assert.equal(fs.readFileSync(file, "utf8"), "working-copy version\n");
  guarded('git commit -m "fix(demo): safe"');
  guarded('git commit -m "chore(archive): close demo"');
  guarded("node /plugin/open-pr.mjs demo", { agent_id: undefined, agent_type: undefined });
  guarded("node /plugin/pr-comment.mjs demo", { agent_id: undefined, agent_type: undefined });
  assert.equal(fs.readFileSync(calls, "utf8").trim().split("\n").length, 4);
});

test("the guard loads only plugin identity and neither can run programs or use the network", () => {
  const source = fs.readFileSync(script, "utf8");
  const identity = fs.readFileSync(path.join(path.dirname(script), "plugin-identity.mjs"), "utf8");
  const load = 'await import("./plugin-identity.mjs")';
  assert.ok(source.includes(load));
  assert.doesNotMatch(source.replace(load, ""), /\b(?:import|require|eval|Function)\b/);
  assert.doesNotMatch(identity.replace('import fs from "node:fs";', "").replace("import.meta.url", ""), /\b(?:import|require|eval|Function)\b/);
  for (const code of [source, identity]) {
    assert.doesNotMatch(code, /\b(?:fetch|WebSocket|spawn|spawnSync|exec|execSync|execFile|execFileSync|fork)\s*\(/);
    assert.doesNotMatch(code, /getBuiltinModule|process\.(?:binding|dlopen|mainModule)/);
  }
  assert.match(source, /for await \(const chunk of process\.stdin\)/);
});

test("guarded leaf identities retain denials without broadening the orchestrator boundary", () => {
  for (const agent_id of ["leaf-id", "/root/step/leaf"]) {
    for (const command of ["git push", "git restore --staged unique.txt", "node /plugin/open-pr.mjs demo"]) {
      const result = invoke(payload(command, { agent_id }));
      assert.equal(result.decision?.permissionDecision, "deny");
    }
    neutral(payload("git diff", { agent_id }));
  }
  neutral(payload("node /plugin/open-pr.mjs demo", { agent_id: undefined, agent_type: undefined }));
});

test("headless Bash binds main and leaf identities, including oversized and missing identity events", () => {
  const env = { ...process.env, [claudeEnv.session]: "fixture", [claudeEnv.agent]: stepAgent, [claudeEnv.commit]: "1" };
  const runHook = (command, extra = {}) => invoke(payload(command, { session_id: "fixture", agent_id: undefined, ...extra }), script, { env });
  assert.equal(runHook("git status").decision, null);
  assert.equal(runHook("git add -- proof.txt").decision, null);
  assert.equal(runHook("git push").decision.permissionDecision, "deny");
  assert.equal(runHook("git commit -m test", { agent_id: "leaf" }).decision.permissionDecision, "deny");
  for (const command of ["X=1 git commit -m x", "(git add -- f)"]) {
    assert.equal(runHook(command, { agent_id: "leaf" }).decision.permissionDecision, "deny");
    const withoutCommit = invoke(payload(command, { session_id: "fixture", agent_id: undefined }), script,
      { env: { ...env, [claudeEnv.commit]: "0" } });
    assert.equal(withoutCommit.decision.permissionDecision, "deny");
  }
  for (const extra of [{ session_id: "foreign" }, { agent_type: "unmapped" }, { agent_type: undefined }]) {
    assert.equal(runHook("git status", extra).decision.permissionDecision, "deny");
    assert.equal(runHook("x".repeat(70000), extra).status, 2);
  }
  for (const identity of [{}, { agent_id: "leaf" }]) {
    assert.equal(runHook(oversizedCommand, identity).status, 2);
  }
});
