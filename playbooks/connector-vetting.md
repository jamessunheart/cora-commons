# Connector vetting

Version 0.1 (draft), December 2026.

Use this to choose and add a connector that removes a named bottleneck, with the least access it needs, clear evidence and a named owner.

## Steps

1. **Discover.** For a named bottleneck, check the vendor's official directory and the official registry for connectors. Keep a short "worth investigating" list: what it serves and the time it could save.
2. **Evaluate.** Compare official options with community ones. Record how it signs in (prefer OAuth), what access and data it asks for, whether it can read and write, who maintains it, and what it costs.
3. **Review security.** Check least access, how data is handled, how exposed it is to prompt injection, who maintains it, and supply-chain risk for anything unofficial. Reject unclear origin or too much access.
4. **Test narrowly.** Use the smallest access and non-critical data. Read-only first. Run one bounded real task only after the right person has approved it. Do not test on private or customer data. No writes without explicit approval.
5. **Add it.** Record the connector in a list with its source, the access it has, its owner and the date checked. Link the playbooks that use it.

## Stop rules

- Unclear origin or too much access: stop.
- Any request for a password or token in a chat, issue or file: stop. Secrets never go there.
- Disconnect a connector when it is no longer in use.

## Keep it clean

No account names, no contacts, no secrets. See [playbooks/README.md](README.md).

## Changelog

- 0.1, 2026-12-03: first public version, rewritten in plain words from internal notes.
