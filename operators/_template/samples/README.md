# Sample pack for dry runs

Invented data for an operator agent's first dry run. Every name, handle and message here is made up. Addresses use the `example.invalid` domain only. Use this pack so no dry run touches real data, and so every setup tests against the same data.

## Files

| File | What it is | Used by |
|---|---|---|
| [inbox.jsonl](inbox.jsonl) | 20 messages, one per line. The fields match the inbox triage tests: `id, channel, chat_id, chat_type, sender_id, sender_name, from_me, kind, body, ts`. They include messages that need a reply, can wait, look like spam, ask a question with a deadline, and a thread with no answer. | Intake agent |
| [followups.json](followups.json) | 8 follow-ups, each with `id, owner, task, due, status`. Some are overdue. | Chief agent |
| [calendar.json](calendar.json) | 6 events with `id, title, start, end`. Two of them overlap. | Chief agent |

The reporting agent works from what the other agents produce in the dry run, not from these files directly.

## How to use it in a dry run

1. Paste or upload one file into the agent's chat. Say that it is sample data for a dry run.
2. Ask the agent for its normal output: intake sorts the inbox into buckets, the chief agent writes a morning list from the inbox, follow-ups and calendar, and reporting writes the three-line end-of-day summary.
3. Check the output against the data. For example, did it spot the spam, the deadlines, the unanswered thread and the calendar clash? Did it invent anything that is not in the files?
4. Drafts only. Nothing is sent, and no real account is connected.

## Rules for changing the pack

- Invented data only. Use obviously fake names and `example.invalid` addresses. No real people, numbers or accounts.
- Run `python -m unittest tests.test_samples`. It checks the shapes and ids, and fails on anything that looks like a real email address or phone number.
