import assert from "node:assert/strict";
import test from "node:test";
import { mechanic, sitDownOn } from "./index.ts";

test("sitting down starts off", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(sitDownOn({}), false);
  assert.equal(sitDownOn({ "sit-down": true }), true);
});
