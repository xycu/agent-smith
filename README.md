# agent-smith-plugins

Preview until stage 3. [Source repository](https://github.com/xycu/agent-smith).

## 10x-orchestrate

Run the 10xDevs pipeline with a dedicated subagent and model routing for each step.

Claude Code

    claude plugin marketplace add xycu/agent-smith#plugins
    claude plugin install 10x-orchestrate@agent-smith-plugins

Codex

    codex plugin marketplace add xycu/agent-smith --ref plugins
    codex plugin add 10x-orchestrate@agent-smith-plugins

Run `/10x-orchestrate:10x-pipeline <change-id>` in Claude Code.

## openspec-orchestrate

Run the OpenSpec pipeline with a dedicated subagent and model routing for each step.

Claude Code

    claude plugin marketplace add xycu/agent-smith#plugins
    claude plugin install openspec-orchestrate@agent-smith-plugins

Codex

    codex plugin marketplace add xycu/agent-smith --ref plugins
    codex plugin add openspec-orchestrate@agent-smith-plugins

Run `/openspec-orchestrate:openspec-pipeline <change-name>` in Claude Code.
