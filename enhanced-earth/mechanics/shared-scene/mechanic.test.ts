import assert from "node:assert/strict";
import test from "node:test";
import { mechanic, sharedSceneOn } from "./index.ts";

test("the shared scene starts off", () => {
  assert.equal(mechanic.flag, "shared-scene");
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(sharedSceneOn({}), false);
  assert.equal(sharedSceneOn({ "shared-scene": true }), true);
});
