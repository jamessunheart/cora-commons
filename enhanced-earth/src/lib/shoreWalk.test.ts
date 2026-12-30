import assert from "node:assert/strict";
import { test } from "node:test";
import { ARRIVAL_PALMS } from "./shoreRules.ts";
import { SHORE_PALMS, SHORE_SOLIDS, SHORE_SPEED, isSolidAt, stepShore } from "./shoreWalk.ts";

const look = { x: 14.6, z: -7.2 };
const start = { x: 0, z: 0 };

test("ahead goes where the camera looks, and back undoes it", () => {
  const ahead = stepShore(start, { x: 0, z: -1 }, look, 0.05);
  assert.ok(ahead.x * look.x + ahead.z * look.z > 0);
  assert.ok(Math.abs(ahead.x * look.z - ahead.z * look.x) < 1e-9);
  const home = stepShore(ahead, { x: 0, z: 1 }, look, 0.05);
  assert.ok(Math.hypot(home.x, home.z) < 1e-9);
});

test("right is to the right of where the camera looks", () => {
  const right = stepShore(start, { x: 1, z: 0 }, { x: 0, z: -1 }, 0.05);
  assert.ok(right.x > 0 && Math.abs(right.z) < 1e-9);
});

test("the pace is the same at 20 and 60 frames a second", () => {
  const run = (fps: number) => {
    let at = start;
    for (let i = 0; i < fps; i += 1) at = stepShore(at, { x: 0, z: -1 }, { x: 1, z: 0 }, 1 / fps);
    return at.x;
  };
  assert.ok(Math.abs(run(20) - SHORE_SPEED) < 1e-6);
  assert.ok(Math.abs(run(60) - SHORE_SPEED) < 1e-6);
});

test("nobody walks through a palm, and the camera stays out of it too", () => {
  const [px, pz] = SHORE_PALMS[4];
  let at = { x: px, z: pz - 4 };
  for (let i = 0; i < 80; i += 1) {
    at = stepShore(at, { x: 0, z: -1 }, { x: 0, z: 1 }, 0.05);
    assert.equal(isSolidAt(at.x, at.z, 0.2), false);
  }
  const eye = { x: -5.4, z: 4.6 };
  let walker = { x: 2, z: 0 };
  for (let i = 0; i < 60; i += 1) walker = stepShore(walker, { x: 0, z: 1 }, look, 0.05, eye);
  assert.equal(isSolidAt(walker.x + eye.x, walker.z + eye.z, 0.1), false);
});

test("the World Tree and the arrival palms are solid", () => {
  assert.equal(SHORE_SOLIDS.some((solid) => solid.x === 5.2 && solid.z === -2.4 && solid.r === 0.6), true);
  for (const palm of ARRIVAL_PALMS) {
    assert.equal(SHORE_SOLIDS.some((solid) => solid.x === palm.x && solid.z === palm.z && solid.r === 0.75), true);
    assert.equal(isSolidAt(palm.x, palm.z, 0.2), true);
  }
  assert.equal(isSolidAt(5.2, -2.4, 0.2), true);
});
