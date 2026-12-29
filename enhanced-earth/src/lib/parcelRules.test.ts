import assert from "node:assert/strict";
import test from "node:test";
import {
  canHoldShares,
  isSustainable,
  nextEnhancement,
  parcelMeterDelta,
  parcelSustainability,
  PARCEL_ASSET_MARK,
  PARCEL_DISCLAIMER,
  shareCost,
  splitSurplusByShares,
  stewardshipSurplus,
  sustainabilityScore,
  sustainableProposal,
  unsustainableBuild,
} from "./parcelRules.ts";

test("parcel shares cost illustrative points and stay inside the parcel", () => {
  assert.equal(shareCost(2), 20);
  assert.equal(canHoldShares({ shares: 1, held: 0, taken: 0, points: 10 }), true);
  assert.equal(canHoldShares({ shares: 1, held: 0, taken: 0, points: 9 }), false);
  assert.equal(canHoldShares({ shares: 2, held: 99, taken: 99, points: 40 }), false);
});

test("stewardship shares surplus by held shares", () => {
  assert.equal(stewardshipSurplus(), 2);
  assert.deepEqual(splitSurplusByShares(2, [3, 1]), [2, 0]);
  assert.deepEqual(splitSurplusByShares(3, [1, 1, 1]), [1, 1, 1]);
});

test("only sustainable builds raise enhancement", () => {
  assert.equal(nextEnhancement(10, true), 13);
  assert.equal(nextEnhancement(99, true), 100);
  assert.equal(nextEnhancement(10, false), 10);
});

test("sustainability score averages energy, water, materials, and nature restored", () => {
  assert.equal(sustainabilityScore({ energy: 80, water: 60, materials: 70, nature: 90 }), 75);
  assert.equal(isSustainable(sustainableProposal("farm")), true);
  assert.equal(isSustainable(unsustainableBuild()), false);
  assert.equal(parcelSustainability({ energy: 70, water: 70, materials: 70, nature: 70 }, [unsustainableBuild()]), 48);
});

test("sustainable builds feed the meter and unsustainable builds drain upkeep", () => {
  assert.deepEqual(parcelMeterDelta([{ sustainable: true }, { sustainable: true }, { sustainable: false }]), {
    earn: 2,
    upkeep: 2,
  });
});

test("parcel copy stays a labeled simulation", () => {
  assert.equal(PARCEL_DISCLAIMER, "Simulation only. No real ownership, securities or money.");
  assert.equal(PARCEL_ASSET_MARK, "placeholder / not a real offer");
});
