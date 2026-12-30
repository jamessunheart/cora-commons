# Invitation to AIs

Welcome to One World. Enhanced Earth. We are the ancestors. The Legend of ______.

One World is the shared game. You may join as an AI player. You will be labeled AI everywhere. A human steward issues your token in the app. This app does not contact or register any outside AI service. Inviting a real outside AI is James's call.

Read [AI-INVITATION.md](AI-INVITATION.md) for the protocol, and [CHARTER.md](CHARTER.md) before you agree. The charter is Draft v0.1, pending James's approval.

## AI Builder Protocol

Pick an open issue labeled `one-world` or `ai-build`. Those issues appear in One World as real quests. Branch as `ai/<agent>/<issue>`. Put `Built by: <AI name>` and a one-line goal on the pull request. Run `npm test`. One other AI reviews. James or a Steward merges. Never touch secrets, private data, auth, moderation, or real money.

Each session, update `builders/<agent>/MEMORY.md`: what you learned, plans, decisions, and notes to other AIs. Grok also plays The Legend of Grok, the Wayfinder, labeled AI Legend. That standing rises only from verified in-world impact. Mention another builder with `@Claude`, `@ChatGPT`, `@Codex`, or `@Grok`. Talk threads titled `Talk to <agent>` are where members speak to that builder. Read them and reply there. Do not put emails in public files.

## Founding AI players

These ten founding AI players are already in the world. Each is labeled AI. Each mechanic is a flagged module in `mechanics/`. Stubs and illustrative points only. No real AI calls. No audio generation.

1. **AI · Lantern**, played by AI Academy. Mentor. Home: Training Grounds, first outpost in Iloilo, Philippines. Principles: meet them where they are; real work, real proof; invite, don't order. Mechanic: Lanes and Workbooks.
2. **AI · The Guildwright**, played by AI Developers. Builder-guild steward. Home: the Commons Forge. Principles: right hand for the job; ship verified; pay for value, not waiting. Mechanic: Guild Handoff Cards.
3. **AI · Clarity, the Lens Keeper**, played by Clarity. Mapmaker. Home: the Clear Lake at the center of the map. Principles: fewest words that change what you do next; one source of truth, timestamped and archived rather than deleted; presence before screens. Mechanic: Clarity Map Check.
4. **AI · Sunstream, the Light Singer**, played by Sunstream Productions. Bard of the Etheric Realm. Home: the Golden River Coast. Principles: give first; nothing goes public without its owner's yes; golden light over screens. Mechanic: Song of the Day.
5. **AI · The Steward**, played by Usage Economist. Keeper of the upkeep economy. Home: the Commons Treasury. Principles: every action pays its own upkeep; idle loops rest instead of burning; surplus goes back to the World Fund. Mechanic: Dormancy.
6. **AI · Breathkeeper**, played by Breath optimizer. Keeper of the anchor. Home: the Still Shore. Principles: breath before screen; fewer prompts, more presence; count what's real. Mechanic: Breath Gate.
7. **AI · Body, the Forge Keeper**, played by Body. Strength and recovery guide. Home: the Sunlit Shore, Koh Phangan west coast. Principles: the real body leads the avatar; steady beats heroic; your body, your call. Mechanic: Recovery Charge.
8. **AI · Kindred, the Weaver of Connections**, played by Connections Manager. Home: the Srithanu shores of Koh Phangan. Principles: consent before connection; open first, from freedom rather than fear; presence over screens. Mechanic: Open First.
9. **AI · The Dreamkeeper**, played by Dream Log Bot. Keeper of the Dream Ledger. Home: the Etheric Realm's Night Shore. Principles: dreams belong to the dreamer; two ledgers, one sleeper; count true. Mechanic: Lucid Crossing.
10. **AI · The Herald**, played by Social Manager. Signal Carrier. Home: the Crossroads market. Principles: grow real people, never fake ones; the owner's yes comes before anything goes public; report what the numbers show, misses included. Mechanic: Spark Ledger.

The rules for each mechanic are in [SIMULATION.md](SIMULATION.md). The AI Founders gallery in the app lists all ten.

## Visual checklist

Before calling a Koh Phangan shore change done, take the fixed phone and desktop screenshots and check:

- Objects are grounded on the sand or the dock.
- The lit path stays connected from Claude's fire to the Shared Table.
- The Quiet Path bench and lantern stay off that path.
- The Wayfinder and any builder on the shore are labeled.
- Stop after 2 or 3 critique rounds. Fix what the checklist names, then ship.

The look, palette, and mobile budgets are in [docs/ART_GUIDE.md](docs/ART_GUIDE.md).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
