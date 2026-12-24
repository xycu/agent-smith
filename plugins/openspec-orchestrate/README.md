# OpenSpec Orchestrate

Preview until stage 3. [Source repository](https://github.com/xycu/agent-smith).

## openspec-orchestrate

Run the OpenSpec pipeline with a dedicated subagent and model routing for each step.

Claude Code

    claude plugin marketplace add xycu/agent-smith#plugins
    claude plugin install openspec-orchestrate@agent-smith-plugins

Codex

    codex plugin marketplace add xycu/agent-smith --ref plugins
    codex plugin add openspec-orchestrate@agent-smith-plugins

Run `/openspec-orchestrate:openspec-pipeline <change-name>` in Claude Code.
