# Slugification specification

## Purpose

Convert text into a lowercase slug for display in a URL.

## Requirements

### Requirement: Normalize words
The function SHALL trim the input, convert it to lowercase and replace each sequence of whitespace with one dash.

#### Scenario: Multiple words
- **WHEN** the input is `"  Hello   World  "`
- **THEN** the result is `"hello-world"`
