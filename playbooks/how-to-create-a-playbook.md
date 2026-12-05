# How to create a playbook

Version 0.1 (draft), December 2026.

Use this when a task has been done twice, when something keeps getting stuck, or when a goal has repeating steps.

## Steps

1. **Trigger.** Write what starts the playbook: a task done twice, a bottleneck, or a goal with repeat steps.
2. **Outcome.** Name the result and the test that proves it. "Done means ..."
3. **Work backward.** List what must be true first. Clear those first.
4. **Write the loop** as numbered steps: input, action, output, check.
5. **Route each step.** For each step, ask who or what can do it: an agent, a connector, a tool, or a person. Use a person only when nothing else can, and ask for one clear approval.
6. **Point, don't copy.** Link to other pages instead of copying their text.
7. **Add guardrails.** Limits on cost and time, stop rules, a truth rule (verify before you say done) and a review step.
8. **Add a log.** Every run adds a dated line: what happened, what was learned.
9. **Version it.** Start at 0.1. Move to 1.0 after one verified run. Every change gets a dated changelog line in the same pull request.
10. **Graduate it.** A proven playbook can become an agent (see [how to build an agent](how-to-build-an-agent.md)), and later a BRICK.

## Rule: no changelog line, no edit

A change to a playbook without a changelog line (version, date, who, reason) is a defect. Reviewers check this.

## Keep it clean

No names of clients, no contacts, no prices, no secrets. See [playbooks/README.md](README.md).

## Changelog

- 0.1, 2026-12-03: first public version, rewritten in plain words from internal notes.
