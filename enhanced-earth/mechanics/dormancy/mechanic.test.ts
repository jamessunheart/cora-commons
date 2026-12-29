import assert from "node:assert/strict";
import { test } from "node:test";
import { dormancyUpkeep, isDormant, mechanic } from "./index.ts";

test("dormancy starts after 3 idle cycles and a human override wakes it", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(isDormant(2, false), false);
  assert.equal(isDormant(3, false), true);
  assert.equal(isDormant(3, true), false);
  assert.equal(dormancyUpkeep(4, true), 0);
  assert.equal(dormancyUpkeep(4, false), 4);
});
