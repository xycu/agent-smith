## Why

Repeated separators make a slug harder to read.

## What Changes

Collapse consecutive dashes to a single dash in the resulting slug. Preserve the existing normalization behavior.

## Capabilities

### Modified Capabilities

- `slugification` gains a requirement for repeated dash separators.

## Impact

Update the slug function and its Node.js tests.
