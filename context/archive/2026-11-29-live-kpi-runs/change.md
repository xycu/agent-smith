---
change_id: live-kpi-runs
title: Scheduled live runs on a tiny fixture project that record speed, token and interactivity KPIs
status: archived
created: 2026-11-29
updated: 2026-11-30
archived_at: 2026-11-30T22:42:00Z
---

## Notes

Agreed with the owner on 2026-11-29.

**Goal.** A cheap, repeatable live run of the whole pipeline that measures how fast it is, how many tokens it uses and how often it would need a human. Target: each step below 100k tokens, ideally below 50k.

**Fixture project (in-repo template).**
- One base project: a single ES module (for example `slugify(text)`), `node:test` tests, `README.md`, `AGENTS.md`. No dependencies, gate is `node --test`.
- Two boilerplates built from the base: a 10xDevs one (base plus `context/` with one seeded change) and an OpenSpec one (base plus `openspec/` with config, one spec and one seeded change). Never both frameworks in one project: users pick one, so that mix is not worth testing.
- The seeded change is trivial but has a real acceptance check (for example "collapse repeated dashes").
- A script copies a boilerplate into a scratch project for each run. Not a separate GitHub repo, so the push and pull-request path (`open-pr.mjs`, `pr-comment.mjs`) stays out of scope.

**CI workflow.**
- Dedicated workflow, triggers `schedule` and `workflow_dispatch` only (never `pull_request_target`), GitHub-hosted runners only.
- Weekly: the two Claude-only configurations (10x and OpenSpec).
- Monthly: the full suite, {claude, codex, split} × {10x, openspec}.
- Manual dispatch can run either set.
- API keys in GitHub secrets: Anthropic and OpenAI (Codex), 100 USD each. Set a spend limit per key in the provider console as the hard stop; the router budget halt is the soft stop.

**KPIs, captured as fully as possible per run and per step.**
- Speed: wall time per run and per step.
- Tokens and cost per step, with model and effort; usage coverage (steps with measured figures).
- Interactivity (lower is better, target 0): halts needing the owner, owner-decision asks, permission refusals, retries, escalations.
- Outcome: done or halted, with the halt reason.
- Sources: `run.jsonl`, `status --report`. One KPI JSON per configuration, kept as a CI artifact and appended to a `kpi-history` branch (artifacts expire).

**10x toolkit in CI (owner, 2026-11-29).** Checked out from a private repository with a deploy key or token in a GitHub secret. Never copied into this public repository, run artifacts or `kpi-history`.

**Open question for research.** Can headless Claude Code and Codex in CI load this plugin from the checkout? This decides the design.

**Roadmap fit.** Not a slice yet. Supports S-20 (live runs across the six configurations) and FR-017 (parked savings experiments).
