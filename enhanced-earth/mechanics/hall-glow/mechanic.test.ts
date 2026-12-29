import assert from "node:assert/strict";
import { test } from "node:test";
import { hallGlowOn, mechanic } from "./index.ts";

test("hall glow stays off until its feature flag is on", () => {
  assert.equal(mechanic.flag, "hall-glow");
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(hallGlowOn({}), false);
  assert.equal(hallGlowOn({ "hall-glow": true }), true);
});
