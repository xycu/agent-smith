# publication-report Specification

## Purpose
Defines what the orchestrator tells the user in its final message about the end-of-run publication of a run: the leftover commit, the push and the pull request.

## Requirements

### Requirement: Failed final commit is reported
In both chains, when the publication result carries a non-null `commitError`, the orchestrator SHALL add to its final message the line `Pull request: the final commit failed, <commitError>. Uncommitted files remain only in the run worktree <run root>`, in addition to the other publication lines.

#### Scenario: Leftover commit fails and the push succeeds
- **WHEN** publication returns `committed: false`, `commitError: "git timed out"`, `pushed: true` and a created pull request
- **THEN** the final message holds the usual `Pull request: created, <url> ...` line
- **AND** it holds `Pull request: the final commit failed, git timed out. Uncommitted files remain only in the run worktree <run root>`

#### Scenario: Leftover commit fails and the push is stopped
- **WHEN** publication returns `committed: false`, a non-null `commitError` and `pushed: false`
- **THEN** the final message holds both the `Pull request: NOT pushed, ...` line and the failed final commit line

#### Scenario: No failed commit
- **WHEN** publication returns `commitError: null`
- **THEN** the final message holds no failed final commit line

#### Scenario: Script error
- **WHEN** the publication script exits non-zero or prints no JSON object
- **THEN** the final message holds only the script error line and no failed final commit line

### Requirement: Both chains carry the same instruction
The 10x chain and the OpenSpec chain SHALL carry the failed final commit instruction in their pull request publication procedure with the same line text, and a repository test SHALL fail when either chain lacks it.

#### Scenario: Instruction missing from one chain
- **WHEN** the instruction is removed from the publication procedure of one chain
- **THEN** the repository test for that chain fails
