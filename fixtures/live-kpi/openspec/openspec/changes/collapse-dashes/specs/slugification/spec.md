## ADDED Requirements

### Requirement: Collapse repeated dashes
The function SHALL collapse every consecutive run of dashes in the resulting slug to a single dash.

#### Scenario: Repeated literal separators
- **WHEN** `slugify("a---b")` runs
- **THEN** it returns `"a-b"`
