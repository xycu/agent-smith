# Two-plugin acceptance

## Local build

On 2026-12-24 the build at `8d4c2a69` passed 14 build and single-plugin tests with Node 24.19.0. Two builds were identical. Claude Code 2.1.352 validated the marketplace and both plugins. See [Progress, rows 1.1–1.5](plan.md#progress).

## Real runs and installation

Before merge, use the local build with the combined plugin disabled. After merge, install from the `plugins` branch. Record the date, tool versions, source commit, result and report link for each run.

| Plan row and check | Date | Tool versions | Source commit | Result | Run report |
| --- | --- | --- | --- | --- | --- |
| 5.3 Claude Code, full 10x run with only `10x-orchestrate` | 2026-12-24 | Claude Code 2.1.352 | `32f8755a` | Passed: `done`, impl review APPROVED | [Live checks](evidence/command-live-runs.md#full-runs-on-claude-code-one-plugin-each-53-and-54) |
| 5.4 Claude Code, full OpenSpec run with only `openspec-orchestrate` | 2026-12-24 | Claude Code 2.1.352, OpenSpec 2.0.0 | `32f8755a` | Passed: `done`, OpenSpec verify PASS WITH WARNINGS | [Live checks](evidence/command-live-runs.md#full-runs-on-claude-code-one-plugin-each-53-and-54) |
| 5.5 Codex, first step with only `10x-orchestrate` | 2026-12-24 | codex-cli 0.180.0 | `32f8755a` | Passed: `plan` ok after one neutral retry | [Live checks](evidence/command-live-runs.md#first-step-hosted-by-codex-one-plugin-each-55) |
| 5.5 Codex, first step with only `openspec-orchestrate` | 2026-12-24 | codex-cli 0.180.0, OpenSpec 2.0.0 | `32f8755a` | Passed: `os-apply` ok after two neutral retries | [Live checks](evidence/command-live-runs.md#first-step-hosted-by-codex-one-plugin-each-55) |
| 5.6 Headless Claude, 10x step with both previews enabled | 2026-12-24 | Claude Code 2.1.352 | `32f8755a` | Passed: `plan` completed | [Live checks](evidence/command-live-runs.md#headless-claude-step-with-both-plugins-enabled-56) |
| 5.6 Headless Claude, OpenSpec step with both previews enabled | 2026-12-24 | Claude Code 2.1.352, OpenSpec 2.0.0 | `32f8755a` | Passed: `os-propose` completed; `os-apply` was refused by the local sandbox | [Live checks](evidence/command-live-runs.md#headless-claude-step-with-both-plugins-enabled-56) |
| 5.7 Claude Code, install both previews from `plugins` | 2026-12-24 | Claude Code 2.1.352 | `79e2a8e4` | Passed: both installed and enabled, files equal the branch | [Checks after the merge](evidence/command-after-merge.md#installation-from-the-branch-57) |
| 5.7 Codex, install both previews from `plugins` | 2026-12-24 | codex-cli 0.180.0 | `79e2a8e4` | Passed: both installed and enabled, files equal the branch | [Checks after the merge](evidence/command-after-merge.md#installation-from-the-branch-57) |
