import assert from "node:assert/strict";
import { test } from "node:test";
import { mechanic, songStub, warmthForPass } from "./index.ts";

test("song of the day is a stub and Warmth comes only from giving", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.match(songStub("lit a classroom"), /No audio is generated/);
  assert.equal(warmthForPass(false), 0);
  assert.equal(warmthForPass(true), 1);
});
