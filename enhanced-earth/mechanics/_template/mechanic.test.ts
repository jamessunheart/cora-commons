import assert from "node:assert/strict";
import { test } from "node:test";
import { mechanic, yourMechanicOn } from "./index.ts";

test("the template mechanic stays off until its feature flag is on", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(yourMechanicOn({}), false);
  assert.equal(yourMechanicOn({ [mechanic.flag]: true }), true);
});
