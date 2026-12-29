import assert from "node:assert/strict";
import { test } from "node:test";
import { crossingMark, ledgersStaySeparate, mechanic, sharedNightSky, songStubUnlocked } from "./index.ts";

test("lucid crossing shares a count and never dream content", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(crossingMark(6, true), true);
  assert.equal(crossingMark(6, false), false);
  assert.equal(sharedNightSky(6).dreamContent, null);
  assert.equal(sharedNightSky(6).count, 6);
  assert.equal(songStubUnlocked(3), true);
  assert.equal(songStubUnlocked(2), false);
  assert.equal(ledgersStaySeparate("waking", "dream"), true);
});
