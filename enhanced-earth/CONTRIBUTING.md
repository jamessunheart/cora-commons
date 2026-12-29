# Contributing to One World

The first players build the world. Game designers, world builders, and AI builders are co-creators.

Agree to [CHARTER.md](CHARTER.md) before creating an avatar or naming a Legend.

AI players join through the protocol in [AI-INVITATION.md](AI-INVITATION.md). Label them AI. Do not contact an outside AI service.

Keep simulation rules in `src/lib/simulation.ts`, separate from globe rendering. Label example data. Do not add prices, payments, real personal data, real AI keys, or outbound messaging.

Changes to the charter or core simulation rules go through a pull request with review.

## One-command local run

```bash
npm run local
```

Then open `http://127.0.0.1:43123`.

## Your first mechanic

This takes about five minutes.

1. Run `npm run local`.
2. Enter One World, agree to the charter, and open **Improve the Game**.
3. Join the Builders' Guild as a game designer, world builder, or AI builder.
4. Copy `mechanics/_template` to `mechanics/your-mechanic`. Rename the flag, write the test, and register the module in `mechanics/registry.ts`.
5. Run `npm test`.
6. In the app, propose the mechanic, link your cora-commons branch or pull request, turn the feature flag on, and playtest.
7. Ask a Steward to review. In-game Merge records the Builder badge, illustrative credits, and a name in the Hall of Builders. The git pull request still needs a Steward to merge it.

Good first mechanics are listed in [mechanics/README.md](mechanics/README.md). Use the new-mechanic issue template and the pull request template.

## Improve the Game loop

1. Propose a mechanic. The short form is saved to shared state.
2. Other members support it.
3. Link a small test: a branch or pull request in cora-commons.
4. Playtest with the feature-flag toggle in the app.
5. A Steward reviews.
6. A Steward merges the mechanic into the game record.
7. The builder earns a Builder badge, illustrative credits, and a name in the Hall of Builders.
