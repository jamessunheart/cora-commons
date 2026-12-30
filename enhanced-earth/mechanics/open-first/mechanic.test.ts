import assert from "node:assert/strict";
import { test } from "node:test";
import { mechanic, openFirstOutcome } from "./index.ts";

test("rejection is information and never a loss", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.deepEqual(openFirstOutcome("accept"), { resonanceEach: 2, curiosity: 0 });
  assert.deepEqual(openFirstOutcome("decline"), { resonanceEach: 0, curiosity: 1 });
  assert.deepEqual(openFirstOutcome("ignore"), { resonanceEach: 0, curiosity: 1 });
});
