# Stage 2 tasks

**Status: the owner approved stage 2 on 2026-12-26, for about 14 to 16 USD.** This file was committed before the first run of stage 2 started. The design and the decision rule are in `cohort-redesign.md` and did not change.

## Procedure

1. The chain runs once per task with drop `0` and is stopped when the router starts implement. This gives the plan and its review. These runs are not measured; their cost counts against the cap. They may run at the same time.
2. A task whose last plan review has no findings that count (no critical finding and no warning) is skipped and recorded. The next reserve takes its place.
3. Both arms of a pair start from that plan and review, byte for byte. A dry check without models must show `opus` at `medium` with drop `0` and `sonnet` at `high` with drop `1`. A pair that does not show this is skipped and recorded in the same way.
4. The six arms run one after another, in new repositories at base `19abbfc1731b9ca156ef0c4840ea879b89fd220b`. The first pair starts with the baseline arm, the second with the routed arm, the third with the baseline arm.

The fixed test of a task holds the examples below. Each fixed test passes on a reference solution and fails on the untouched fixture. SHA-256 of the test script, first 16 digits: `d8694aa9678037c8`.

## Tasks

The first three are the sample, in this order. The last two are the reserves, in this order.

### slug-unique

Goal: Add a uniqueSlug export that appends -2, -3 and so on when a slug is taken, with tests. Hash of `change.md`: `27bb4535466f2b18`.

1. Export `uniqueSlug(text, taken)` from `slugify.mjs`. `taken` is an array or a `Set` of slugs. Without a clash the result is `slugify(text)`. Reject any other `taken` with a `TypeError`.
2. Append the first free number from 2 on: `uniqueSlug("Day One", ["day-one"])` returns `"day-one-2"`, with `["day-one", "day-one-2"]` it returns `"day-one-3"`, and with `["day-one", "day-one-3"]` it returns `"day-one-2"`.
3. An empty slug stays empty, also when `taken` holds an empty string. The function never changes `taken`. Document the export in `README.md`.

### slug-cli

Goal: Add a command-line script that slugifies each stdin line, with tests and a README section. Hash of `change.md`: `92d72870b477f67a`.

1. Add `slugify-cli.mjs`. It reads standard input and prints the slug of each line in order: the input `Day One\nDay Two\n` prints `day-one\nday-two\n`. A last line without a newline counts too.
2. Skip lines that are blank: `Day One\n\n  \nDay Two\n` prints two lines. Empty input prints nothing and exits with 0.
3. `--keep-empty` prints an empty line for each blank line. Any other argument prints a message to standard error, nothing to standard output, and exits with 2. Document the script in `README.md`.

### slug-trim

Goal: Collapse repeated dashes, trim edge dashes and treat underscores and dots as separators, with tests. Hash of `change.md`: `f5095c0a327e12ed`.

1. Treat underscores and dots as separators: `slugify("day_one.two")` returns `"day-one-two"`.
2. Collapse repeated separators into one dash: `slugify("alpha -- beta")` returns `"alpha-beta"`.
3. Remove dashes at both ends: `slugify("--Day One--")` returns `"day-one"`, and `slugify("...")` returns `""`. Document the rules in `README.md`.

### slug-unslug

Goal: Add an unslugify export that returns a capitalised phrase, with tests. Hash of `change.md`: `44657ceec855e3ca`.

1. Export `unslugify(slug)` from `slugify.mjs`. It replaces dashes with spaces. Reject a value that is not a string with a `TypeError`.
2. Capitalise the first letter only: `unslugify("day-one")` returns `"Day one"`.
3. Ignore repeated dashes and dashes at both ends: `unslugify("--day--one-")` returns `"Day one"`, and `unslugify("")` returns `""`. Document the export in `README.md`.

### slug-stopwords

Goal: Add an optional stopwords list that slugify removes, with tests. Hash of `change.md`: `e38227448e25631e`.

1. Accept a second argument `options` and leave the result unchanged without it. Reject a value that is not an object with a `TypeError`.
2. `stopwords` is an array of words to remove, in any case: `slugify("The Day of One", { stopwords: ["the", "OF"] })` returns `"day-one"`.
3. Remove whole words only: `slugify("Theory One", { stopwords: ["the"] })` returns `"theory-one"`. When every word is removed the result is an empty string. Document the option in `README.md`.
