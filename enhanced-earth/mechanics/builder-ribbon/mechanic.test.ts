import assert from "node:assert/strict";
import { test } from "node:test";
import { builderRibbonOn, mechanic } from "./index.ts";

test("builder ribbon stays off until its feature flag is on", () => {
  assert.equal(mechanic.flag, "builder-ribbon");
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(builderRibbonOn({}), false);
  assert.equal(builderRibbonOn({ "builder-ribbon": true }), true);
});
