import assert from "node:assert/strict";
import { test } from "node:test";
import { cardScores, humanMayOverride, mechanic } from "./index.ts";

test("a handoff card scores only after a second player verifies", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(cardScores({ claimedBy: "a", verifiedBy: null }), false);
  assert.equal(cardScores({ claimedBy: "a", verifiedBy: "a" }), false);
  assert.equal(cardScores({ claimedBy: "a", verifiedBy: "b" }), true);
  assert.equal(humanMayOverride("human"), true);
  assert.equal(humanMayOverride("ai"), false);
});
