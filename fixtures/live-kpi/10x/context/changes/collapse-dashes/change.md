---
change_id: collapse-dashes
title: Collapse repeated dashes in slugs
status: new
created: 2026-11-29
updated: 2026-11-29
archived_at: null
---

## Goal

Collapse every consecutive run of dashes in a slug to a single dash. For example, `slugify("a---b")` must return `"a-b"`. Preserve the existing baseline cases.

## Verification

Add the example to the module's tests and run `node --test`. All acceptance criteria are automated.
