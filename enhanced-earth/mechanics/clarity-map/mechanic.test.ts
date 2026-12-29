import assert from "node:assert/strict";
import { test } from "node:test";
import { cardInfluence, FOG_AFTER_MS, isFogged, mechanic } from "./index.ts";

test("a map card fogs after 7 days and a human can lift the fog", () => {
  assert.equal(mechanic.defaultEnabled, false);
  const now = 1_000_000_000_000;
  assert.equal(isFogged(now - FOG_AFTER_MS, now, false), true);
  assert.equal(isFogged(now - FOG_AFTER_MS + 1, now, false), false);
  assert.equal(isFogged(now - FOG_AFTER_MS, now, true), false);
  assert.equal(cardInfluence(true), 0);
});
