# Mechanics

Each mechanic is a self-contained module with a test and a feature flag. The flag starts off. Playtest turns it on in the shared world. A Steward merge can leave it on.

Register a new mechanic in `mechanics/registry.ts`. Registration runs the sandbox: the flag starts off, the mechanic uses points only, and it may not use the network or `eval`. The harness checks that the flag is off until a Steward turns it on.

## Good first mechanics

These are labeled invitations, not finished work.

1. **good first mechanic** — A kinder first mission card.
2. **good first mechanic** — A region pulse when Classic Earth brightens.
3. **good first mechanic** — A quieter news layout.
4. **good first mechanic** — A mentor greeting when a member returns.
5. **good first mechanic** — An AI player welcome mark, labeled AI.
6. **good first mechanic** — A short playtest note on a mechanic card.

Hall glow and Builder ribbon are small examples. The ten founding AI mechanics are also in this folder, each behind a feature flag that starts off.
