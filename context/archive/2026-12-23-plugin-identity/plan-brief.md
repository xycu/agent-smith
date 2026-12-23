# Plugin Identity (Stage 2, Part 1) — Plan Brief

> Full plan: `context/changes/plugin-identity/plan.md`
> Research: `context/changes/two-plugins/research.md`

## What & Why

Stage 2 of issue #323 turns the repository into two plugins that can be installed next to each other. Today two copies of the plugin would block each other: their hooks share the same session variables, and the plugin name is fixed in the code. This change removes both problems inside the existing plugin, before anything new is published.

## Starting Point

Stage 1 is merged, so each chain already runs without the other skill folder. In a trial, two copies with shared variables ended with one guard denying every Bash call of the other plugin's step. With own names and own variables, both worked.

## Desired End State

A copy of the plugin with another name guards only its own steps and ignores those of other plugins, also in headless runs. The tests that ran only through the 10x chain also cover OpenSpec. Users of `agent-smith` notice nothing.

## Key Decisions Made

| Decision | Choice | Why | Source |
| --- | --- | --- | --- |
| Delivery | Two pull requests, this one first | The hook change is proven on the current plugin before a new one exists | Plan |
| Plugin name | Read from the manifest at run time | A missed text replacement would switch the guard off without an error | Research |
| Markdown and JSON | Keep the literal names, replaced by the later build | They cannot read a manifest, and the build can check them | Plan |
| Session variables | One set per plugin, derived from its name | Shared variables make one plugin block the other | Research |
| Name with a leading digit | Prefix gets a leading underscore | Some shells drop variables that start with a digit | Research |
| OpenSpec tests | Every case that applies runs for both chains | The OpenSpec plugin must be tested without the 10x skill | Plan |

## Scope

**In scope:** the identity module, variables per plugin, a test with two copies side by side, OpenSpec coverage for seven test files with 143 cases, an ADR amendment.

**Out of scope:** the build, the built branch, CI and Live KPI (`two-plugins`); new names and migration (stage 3); run folders, branches, refs and pull request markers.

## Architecture / Approach

One module reads the plugin name and derives the agent names, the commands and the variable names. Hooks, guard, runner and router use it. The tests read the name from the same manifest, so they also pass in a renamed copy.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Read the name from the manifest | No fixed plugin name in the scripts | The guard must fail closed when the manifest cannot be read |
| 2. Separate variables, prove separation | Two copies run side by side | A hook path that the fake CLI does not cover |
| 3. OpenSpec coverage | Shared tests pass with either skill alone | A case gets lost or weaker while it moves |

**Prerequisites:** the Live KPI run of Monday 2026-12-28 is green before the merge. No other router work merges between this change and `two-plugins`.
**Estimated effort:** medium to large; phase 3 is the biggest.

## Open Risks & Assumptions

- Markdown and JSON still name `agent-smith:` agents, so a renamed copy is complete only after the build of `two-plugins`.
- Runs in progress record drift, and headless Claude steps refuse to continue after the upgrade. Users finish such runs first.
- The headless runner still stops when any other enabled plugin fails to load. That is unchanged.
- OpenSpec cases may uncover real defects. They get their own issue unless a case needs the fix.

## Success Criteria (Summary)

- Two differently named copies run side by side, and neither affects the other.
- The shared tests pass with only one of the two skills present.
- Output, commands and variables of `agent-smith` stay the same.
