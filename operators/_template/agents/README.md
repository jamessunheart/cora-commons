# Agent specs (template)

Copy these into `operators/operator-N/agents/` when James says yes. Replace N with the operator's number. Operators are numbered in order. Their names stay private.

Three trial agents:

| Spec | Job |
|---|---|
| [chief-agent.md](chief-agent.md) | Runs the team. The only agent that may talk to us, through public issues in this repo, and only after the operator and James both say yes. |
| [intake-agent.md](intake-agent.md) | Sorts what the operator lets it see. Never replies. Never opens issues. |
| [reporting-agent.md](reporting-agent.md) | Short true summaries. Never invents results. Never opens issues. |

Each spec has: role, inputs and outputs, labels, what it must never do, starter instructions for a Grok bot, and a setup checklist for the bot-setup person James names.

Follow-up and onboarding agents are not in this template yet.

See [../playbook.md](../playbook.md), [../client-journey.md](../client-journey.md), and [OPERATING.md](../../../OPERATING.md).
