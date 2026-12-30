import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanBreathCount, lightReach, mechanic, screenTimePoints } from "./index.ts";

test("breath count is self-reported and screen time earns nothing", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(cleanBreathCount(0), null);
  assert.equal(cleanBreathCount(8), 8);
  assert.ok(lightReach(20) > lightReach(4));
  assert.equal(screenTimePoints(), 0);
});
