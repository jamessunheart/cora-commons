import assert from "node:assert/strict";
import { test } from "node:test";
import { SHORE_SOLIDS, isSolidAt } from "../../src/lib/shoreWalk.ts";
import { TIDE_BIN, mechanic, newTide, tideLineOn, tideStep, type TideState } from "./index.ts";

const visit = (state: TideState, id: string) => {
  const item = state.items.find((entry) => entry.id === id)!;
  return tideStep(state, { type: "move", x: item.x, z: item.z });
};

test("the Tide Line stays off until its feature flag is on", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(tideLineOn({}), false);
  assert.equal(tideLineOn({ [mechanic.flag]: true }), true);
});

test("walking past before choosing picks nothing up", () => {
  const start = newTide();
  assert.equal(visit(start, "bottle"), start);
});

test("carrying it all to the bin cleans the beach, and glass is only flagged", () => {
  let state = tideStep(newTide(), { type: "carry" });
  for (const id of ["bottle", "bag", "glass"]) state = visit(state, id);
  assert.equal(state.stage, "carrying");
  state = tideStep(state, { type: "move", ...TIDE_BIN });
  assert.equal(state.stage, "clean");
  assert.deepEqual(state.items.map((item) => item.state), ["binned", "binned", "flagged"]);
});

test("the bin does not finish the quest early", () => {
  const state = visit(tideStep(newTide(), { type: "carry" }), "bottle");
  assert.equal(tideStep(state, { type: "move", ...TIDE_BIN }).stage, "carrying");
});

test("leaving it carries no penalty and can be undone", () => {
  const left = tideStep(newTide(), { type: "leave" });
  assert.equal(left.stage, "left");
  assert.deepEqual(tideStep(left, { type: "again" }), newTide());
});

test("every piece and the bin can be reached on foot", () => {
  assert.ok(SHORE_SOLIDS.length > 0);
  for (const spot of [...newTide().items, TIDE_BIN]) assert.equal(isSolidAt(spot.x, spot.z), false);
});
