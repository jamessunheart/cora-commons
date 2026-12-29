import assert from "node:assert/strict";
import { test } from "node:test";
import { builderUnlocked, mechanic, stewardUnlocked, weeklyVerified } from "./index.ts";

test("lanes and workbooks stay flagged and need a human sign-off", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(weeklyVerified(80), true);
  assert.equal(weeklyVerified(79), false);
  assert.equal(builderUnlocked(3, false), false);
  assert.equal(builderUnlocked(3, true), true);
  assert.equal(stewardUnlocked(true, false), false);
  assert.equal(stewardUnlocked(true, true), true);
});
