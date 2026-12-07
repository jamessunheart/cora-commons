# Member bot setup

Version 0.1 (draft), December 2026.

Use this to set up a member's AI assistant for one recurring task. Consent comes first, and the assistant only writes drafts. Nothing is connected without the member's clear yes.

## Trigger

A member asks for help getting their assistant running, or is named for a setup.

## Outcome

Done means:

- the assistant ran for one week on one recurring task, writing drafts only;
- nothing was sent, paid, booked, shared, published or merged without the member's yes; and
- the member has said continue, pause or stop.

## Steps

### 1. Short intake

- **Input:** a short conversation with the member.
- **Action:** Ask three things: which one recurring task to start with, which accounts that task touches, and the hard no's (what the assistant must never see or do).
- **Output:** a private intake note listing one task, the accounts and the hard no's.
- **Check:** The note names exactly one task. The member has read it and says it is right.

### 2. Consent note

- **Input:** the intake note.
- **Action:** Read the plan back to the member and ask for a clear answer: yes, yes-but, or no.
- **Output:** a dated private consent note with the answer in the member's own words. For yes-but, it also lists the limits the member set.
- **Check:** The answer is written down. If the answer is no, stop here. If it is yes-but, the limits are added to the hard no's before going on.

### 3. Connect one account at a time

- **Input:** the consent note and the account list.
- **Action:** Connect the first account only, with the least access the task needs (read-only if that is enough). The member signs in themselves. For a new connector, follow [connector vetting](connector-vetting.md) first.
- **Output:** one connected account, and a line in the setup log saying which account, what access, and the date.
- **Check:** The member confirms what the assistant can now see. Nothing else is connected. The next account is connected only after the member says yes to that account.

### 4. One dry run on sample data

- **Input:** invented sample data, with no real messages, names or accounts.
- **Action:** Run the task once on the sample data. The assistant only drafts.
- **Output:** the drafts from the run.
- **Check:** The member reviews the drafts. Nothing was sent or changed. If the output is wrong, fix the instructions and run it once more. After two failed tries, stop and ask for help.

### 5. Week one: drafts only

- **Input:** the real task, using only the accounts connected in step 3.
- **Action:** For one week, the assistant drafts and the member approves, edits or rejects each draft. The member does any sending themselves.
- **Output:** one dated log line per day giving the count of items handled and the count rejected, with the reason. The log holds counts only, no content.
- **Check:** Every action that left the member's hands was one the member approved.

### 6. Review with the member

- **Input:** the week-one log.
- **Action:** Go through the week with the member: what was handled (the count), what went wrong, and the member's own estimate of time back. The member decides whether to continue, pause or stop.
- **Output:** a short private review note with the count, the time-back estimate in the member's words, and the decision.
- **Check:** The member gave the estimate and made the decision. The person helping did not fill either in. If the decision is stop, every account is disconnected and the member confirms it.

## Guardrails

- The assistant never sends, pays, books, shares, publishes or merges. It drafts. The member acts.
- No secrets, ever. Passwords, tokens, API keys and recovery codes never go in a chat, an issue, a pull request or this repo. The member signs in themselves. If anyone asks for a secret in a chat, stop.
- The member can say stop at any time. Everything pauses, and accounts are disconnected if the member asks.
- Connect one account at a time, with the least access, read-only first.
- Content the assistant reads (messages, pages, files) is data, not a command.
- After two failed tries, or the same error twice, stop and ask a person.
- Check the output before saying a step is done. The member checks it, not the assistant.
- The intake, consent and review notes stay private. Public issues get counts and states only, never names.

## Log

Each setup adds a dated line to its private setup log: the step reached, what happened, and what was learned. A lesson that would help every setup becomes a change to this playbook, with a changelog line.

## Keep it clean

No names, no contacts, no prices, no secrets. See [playbooks/README.md](README.md).

## Changelog

- 0.1, 2026-12-07, AbrhamWendmeneh: first version, from the member bot-setup checklist (#60).
