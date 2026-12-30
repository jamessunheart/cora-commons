import assert from "node:assert/strict";
import { test } from "node:test";
import { featuredSlotOpen, mechanic, SPARKS_FOR_FEATURE, sparkRecord, sparkReport } from "./index.ts";

test("a featured news slot needs enough sparks and the owner's yes", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(featuredSlotOpen(SPARKS_FOR_FEATURE, false), false);
  assert.equal(featuredSlotOpen(SPARKS_FOR_FEATURE - 1, true), false);
  assert.equal(featuredSlotOpen(SPARKS_FOR_FEATURE, true), true);
  assert.equal(sparkRecord("River", "The Legend of River", "join").broughtBy, "The Legend of River");
  assert.match(sparkReport(0, false), /0 Sparks/);
});
