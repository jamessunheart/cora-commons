import assert from "node:assert/strict";
import test from "node:test";
import {
  cleanHostName,
  cleanJoinCode,
  EXAMPLE_HOST_MARK,
  hostActivityPoints,
  hostSurplus,
  hostUpkeep,
  sharedBuildUnlocked,
} from "./hostRules.ts";

test("a shared build unlocks when two players have joined the host", () => {
  assert.equal(sharedBuildUnlocked(1), false);
  assert.equal(sharedBuildUnlocked(2), true);
});

test("hosts earn from member activity and pay upkeep through Support Flow", () => {
  assert.equal(hostActivityPoints(6, 4), 10);
  assert.equal(hostUpkeep(2), 4);
  assert.equal(hostSurplus(10, 4), 3);
  assert.equal(hostSurplus(4, 4), 0);
});

test("host names and join codes stay short and carry no street numbers", () => {
  assert.equal(cleanHostName("Example shore"), "Example shore");
  assert.equal(cleanHostName("12 Harbor Road"), null);
  assert.equal(cleanJoinCode("ShoreKPG"), "shorekpg");
  assert.equal(cleanJoinCode("no"), null);
  assert.match(EXAMPLE_HOST_MARK, /placeholder, not a real partner/);
});
