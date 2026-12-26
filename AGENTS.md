# Repository Guidelines

Orchestrate runs 10xDevs and OpenSpec chains in Claude Code and Codex, as one plugin per chain. A Node.js ESM router selects the next step, model and effort. Each step runs in its own subagent. Read [README.md](README.md) for setup and [docs/REFERENCE.md](docs/REFERENCE.md) for routing only as needed.

## Hard Rules

- Keep routing decisions in `shared/scripts/route.mjs` and the modules it imports, and in `shared/policy.json`, `shared/codex-policy.json` and `skills/*/policy.json`. Both `skills/10x-orchestrate/SKILL.md` and `skills/openspec-orchestrate/SKILL.md` name no literal models, effort levels or tiers. Routing documentation belongs in `docs/REFERENCE.md`.
- `route.mjs` and the modules it imports own `context/changes/<change-id>/orchestrate/run.jsonl` and `meta.json`, and for the OpenSpec chain `openspec/changes/<change-id>/orchestrate/run.jsonl` and `meta.json`. Never edit them by hand or from a skill.
- Git and GitHub: only operations that cannot be undone are forbidden. Code, skills and prompts may commit, branch, add worktrees, write refs, push a branch and create, edit or comment on pull requests and issues. They never: force-push or rewrite pushed history; delete a branch, tag, ref or worktree that holds commits reachable from nowhere else; discard uncommitted work that no commit or ref holds (`git reset --hard`, `git checkout -- <path>`, `git clean`, `git stash drop` or `clear`); pass `--no-verify`; delete a repository, release, tag, issue or comment on GitHub, or change repository settings or branch protection. The router's current git writes and their recovery paths are in ADR-010 (the rollback snapshots the worktree under `refs/orchestrate/` before its `git reset --hard`), and the one commit of the `usage` command for a run in the archive state is in ADR-019; `shared/scripts/pr-comment.mjs` posts the run report and `shared/scripts/open-pr.mjs` pushes the run branch and opens its pull request at every end of a run, never with force and never merging (ADR-017; see Commands). The router never pushes and never calls `gh`.
- Add no npm dependencies. The router uses only `node:` built-ins and must run on Node 24+ (ADR-006).
- Never delete a directory tree with a recursive or forced command (`rm -rf`, `rm -r`, `rimraf`, `find -delete`, `fs.rm`/`fs.rmSync`/`fs.rmdir` with `recursive: true`) in code, tests, skills, prompts or docs. List the files, check the list, delete them one by one, then `rmdir` the empty directories deepest first. Code and tests use `removeTree` from `shared/scripts/remove-tree.mjs`; `tools/test/no-recursive-delete.test.mjs` guards the ban (ADR-016).
- Never edit `context/archive/`; it is read-only by convention.

## Commands

Run only the test files that cover what you changed; CI runs the full suite. Run the full suite only when the user asks or to reproduce a CI failure: `node --test --test-concurrency=2 shared/test/*.test.mjs skills/10x-orchestrate/test/*.test.mjs skills/openspec-orchestrate/test/*.test.mjs tools/test/*.test.mjs` (shell glob, Node 24 and later). The suite drives the real router through the CLI in scratch projects.

Smoke check: in a scratch project that has `context/changes/<id>/change.md` (or, for the OpenSpec chain, `openspec/config.yaml` and `openspec/changes/<id>/`), put `{ "isolation": { "require": false } }` in the chain's policy file (Coding Style), then run `init <id> --goal "<text>"` (`--chain openspec` for that chain) and `status <id>`. It works when `init` returns `action: "run"` with a step; a halt is valid JSON too and proves nothing.

Router: `node shared/scripts/route.mjs <command>`. Every command takes `--chain 10x|openspec` (any other value halts before anything is read); flag details and halt rules are in `docs/REFERENCE.md`.

- `init <id> --goal "<text>" [--rigor lean|standard|thorough] [--provider-mode claude|codex|split] [--archive] [--chrome false] [--pr-comment] [--chain openspec]` — start or resume a run. Every flag also reads `--key=value`. It halts, writing nothing, on words that belong to no flag.
- `next <id> [--agent-id <id>]` — consume `orchestrate/last-result.json`, return the next step.
- `status <id> [--report]` — the per-step model and effort log.
- `risk <id>` — churn hot paths, plan hits and diff hits; writes nothing.
- `usage <id> <n> (--usage-file <path> | --tokens N [--tool-uses N] [--duration-ms N])` — attach a late usage figure to step `<n>`, using numeric flags only for steps without recorded usage evidence (ADR-019).
- `verify-archive <id> [--path <p>]` — read-only; prints whether the change is archived.
- `compare <id> --baseline <dir> [--routed <dir>] [--format md] [--unpinned]` — read-only; routed run against a baseline run.

Run standalone scripts under `shared/scripts/` from the run root, except `prepare-run.mjs`, which runs from the original project root.

- `node <absolute-script-path>/prepare-run.mjs <id> [--chain 10x|openspec]` — prepare isolation before `init`. Runtime JSON has `reason: null` on success and `runRoot: null` on failure. Usage errors exit 2 (ADR-010 Amendment 2).
- `node shared/scripts/open-pr.mjs <id> [--chain 10x|openspec] [--report <p>] [--remote <name>] [--base <branch>] [--draft] [--timeout-ms <n>]` — commit leftovers, push the run branch without force, open or keep its pull request (ADR-017).
- `node shared/scripts/pr-comment.mjs <id> [--report <p>] [--pr <url>] [--timeout-ms <n>]` — post the run report as a comment on the pull request, or edit its earlier comment. `GH_LIVE=1` enables its read-only live tests, which a human runs.
- `node tools/build-plugins.mjs <folder> [--with-tests]` builds both plugins in an empty or new folder.
- `node tools/publish-plugins.mjs <folder>` appends the release build to the `plugins` branch (ADR-008).
- `node tools/version-check.mjs` — exit 0 when every version field is equal and valid SemVer. `node tools/commit-lint.mjs <range>` (for example `main..HEAD`) — exit 0 when every subject is a Conventional Commit; `--title "<text>"` lints one pull request title.

## Commits

Every commit subject follows [Conventional Commits](https://www.conventionalcommits.org/): `type(scope)!: description`, with `type` one of `feat`, `fix`, `docs`, `chore`, `ci`, `refactor`, `perf`, `test`, `build`, `revert`. The owner squash-merges, so the pull request title is the one subject on `main`: `pr-title.yml` lints it and the `commits` job in `ci.yml` lints each branch commit, both advisory. Run PRs get a derived title (ADR-017). Do not put a `BREAKING CHANGE:` line in a commit body unless the change is breaking, because the squash body carries it. The type sets the SemVer bump (ADR-008):

| Commit | Bump |
| --- | --- |
| `feat:` | minor |
| `!` after the type, or a `BREAKING CHANGE:` footer | major |
| any other type | patch (release-please's default when a release has no `feat` or breaking commit) |

`docs`, `chore`, `refactor`, `test`, `build` and `ci` are hidden in the changelog, so a run of only those opens no release PR; `feat`, `fix`, `perf` and `revert` do.
Add a `Co-Authored-By:` trailer for AI-assisted commits.

## Coding Style

- Plain JavaScript ES modules, 2-space indent, double quotes, semicolons, as in `route.mjs`.
- Policy keys are camelCase; step names are kebab-case (`plan-review`, `impl-review`).
- A policy change belongs in `policy.json`. A per-project override belongs in `context/foundation/orchestrate-policy.json` (10x) or `openspec/orchestrate-policy.json` (OpenSpec), never in the router scripts under `shared/scripts/`.
- When you change tier logic (`tierFor` in `shared/scripts/steps.mjs`, `decide` in `skills/10x-orchestrate/scripts/flow.mjs`), update the routing bullets in `docs/REFERENCE.md`. When you change `decideOpenspec` or the verification in `skills/openspec-orchestrate/scripts/openspec.mjs`, update the OpenSpec section of `docs/REFERENCE.md`.
- Only `shared/scripts/chains.mjs` may import a skill from shared code, through its runtime loader. Neither skill imports the other. Shared readers use the synchronous lookup after entry points await `loadChains`. Only `route.mjs` imports `init-permissions.mjs`. The router runs `main()` on import and owns `next`, undo on halt and the commands.

## Layout

- `.claude-plugin/` (`plugin.json`, `marketplace.json`) and `.codex-plugin/plugin.json` (no hooks; ADR-024) — both root manifests share one `name` and `description` (development identity); each catalog entry repeats those of `tools/build-plugins.mjs`. Only the release PR sets `version`; catalog entries have none.
- `skills/10x-orchestrate/` — `SKILL.md` (the orchestrator loop), `policy.json` (10x steps, tiers and prompts) and `baseline-policy.json` (user-copied `compare` baseline, never read by the router).
- `skills/openspec-orchestrate/` — the OpenSpec chain (ADR-013): `SKILL.md` (shared router loop, identical `## Anti-stall rules` to 10x), `policy.json` (the `os-` steps and prompts), `prompts/` (indexed in its `README.md`), `rules/chain.md` (the always-true rules of the chain, ADR-023), `scripts/` (`chain.mjs`, `openspec.mjs`) and `test/` (the OpenSpec tests and `openspec-helpers.mjs`, indexed in its `README.md`).
- `shared/` — common policies, `prompts/worktree.md`, `prompts/advisor.md`, `rules/top.md` and `scripts/` (router and standalone scripts). The 10x skill's `scripts/` hold its `chain.mjs`, `state.mjs`, `preplan.mjs`, `steps.mjs` and `flow.mjs`.
- `shared/test/` — shared module tests and helpers, indexed in its `README.md`.
- `skills/10x-orchestrate/prompts/` — prompt files, indexed in `skills/10x-orchestrate/prompts/README.md`.
- `skills/10x-orchestrate/rules/` — the always-true rule files that no override reaches (`steps/<step>.md`, ADR-023), indexed with the OpenSpec one in `skills/10x-orchestrate/rules/README.md`.
- `skills/10x-orchestrate/test/` — 10x and cross-chain tests, indexed in `skills/10x-orchestrate/test/README.md`.
- `tools/` and `tools/test/` — `version-check.mjs`, `commit-lint.mjs` and `workflow-pins.mjs` (checks `.github/`, root metadata and recursively referenced local actions for remote 40-hex SHA pins with version comments and fails on missing local targets); tests are in the test index.
- `agents/` — `score.md`, the restricted agent of the `score` step.
- `docs/REFERENCE.md` — routing behavior; read it only when the task needs it.
- `docs/ADR/` — architecture decisions, indexed in `docs/ADR/README.md`.
- `context/` — 10x workflow docs (`changes/`, `archive/`, `foundation/`; a README in each). `openspec/` holds this repository's own OpenSpec specs.
- `.github/workflows/` — `ci.yml`, `pr-title.yml`, `release.yml` and `publish-plugins.yml` (ADR-008, ADR-020).

A new test, prompt or ADR gets its row in the README of its folder, not in `AGENTS.md`.

## Releases

Releases are made by [release-please](https://github.com/googleapis/release-please) in the release-PR model (`.github/workflows/release.yml`, `release-please-config.json`, `.release-please-manifest.json`; ADR-008). One release PR collects the changes. Merging it sets the version, creates the tag `vX.Y.Z` and publishes a GitHub Release with the changelog (`CHANGELOG.md`).

- **One version, four fields.** Both `plugin.json` `version`, `marketplace.json` `metadata.version` and the manifest `.` hold the same version; catalog entries carry no `version` (ADR-008 Amendment 3). release-please updates them together; never edit them by hand. `tools/version-check.mjs` fails on drift or an entry `version` in `ci.yml`.
- **Owner setting, once.** Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests". Without it `release.yml` fails when it opens the PR.
- **Release only after a green CI run.** The release job runs from the `workflow_run` of a green CI run of a push to `main`, and only while `main` still points at that commit; ADR-008 Amendment 1 has the rest.
- **No checks on the release PR.** A PR opened with `GITHUB_TOKEN` starts no other workflow. `main` has no required checks, so the owner merges it after reading the diff.
- **Version.** The version is read from `.release-please-manifest.json`. To force a version, put a `Release-As: X.Y.Z` footer on a commit.
