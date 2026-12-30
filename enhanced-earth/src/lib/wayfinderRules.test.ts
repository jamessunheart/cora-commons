import assert from "node:assert/strict";
import test from "node:test";
import { guideCreditAllowed, questCount, WAYFINDER_LEGEND } from "./wayfinderRules.ts";

test("the Wayfinder quest counts only up to the first 100 Legends", () => {
  assert.equal(questCount(0), 0);
  assert.equal(questCount(3), 3);
  assert.equal(questCount(140), 100);
  assert.match(WAYFINDER_LEGEND, /Wayfinder/);
});

test("an opted-out first mission does not credit the guide", () => {
  assert.equal(guideCreditAllowed(false, false), true);
  assert.equal(guideCreditAllowed(true, false), false);
  assert.equal(guideCreditAllowed(false, true), false);
});
