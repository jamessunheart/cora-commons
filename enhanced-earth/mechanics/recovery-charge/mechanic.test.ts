import assert from "node:assert/strict";
import { test } from "node:test";
import { chargeStamina, mechanic, strengthUnlocked } from "./index.ts";

test("recovery charges stamina and strength needs a balanced week", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(chargeStamina(4, true, false), 6);
  assert.equal(chargeStamina(4, false, true), 2);
  assert.equal(strengthUnlocked(3, 3), true);
  assert.equal(strengthUnlocked(6, 1), false);
  assert.equal(strengthUnlocked(2, 0), false);
});
