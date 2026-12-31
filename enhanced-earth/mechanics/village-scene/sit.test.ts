import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { REACH, reached, seatNear, seatsOf, sitLine } from "../../src/one/sit.js";

type Place = { id: string; asset: string; x: number; z: number; solid?: number };
type Seat = { id: string; bench: string; byFire: boolean; x: number; z: number; yaw: number; front: { x: number; z: number } };
const places: Place[] = JSON.parse(readFileSync("public/one/village.scene.json", "utf8")).places;
const seats: Seat[] = seatsOf(places);
const fire = places.find((place) => place.asset === "fire-circle")!;

test("every bench in the scene has two places to sit", () => {
  assert.equal(seats.length, places.filter((place) => place.asset === "log-bench").length * 2);
  assert.equal(new Set(seats.map((seat) => seat.id)).size, seats.length);
});

test("round the fire you face the fire, and on the quiet bench you face the sea", () => {
  for (const seat of seats.filter((one) => one.byFire)) {
    const gap = Math.hypot(fire.x - seat.x, fire.z - seat.z);
    const facing = (Math.sin(seat.yaw) * (fire.x - seat.x) + Math.cos(seat.yaw) * (fire.z - seat.z)) / gap;
    assert.equal(facing > 0.9, true, seat.id);
  }
  const quiet = seats.filter((seat) => seat.bench === "koh-phangan/quiet-path/bench");
  assert.equal(quiet.length, 2);
  for (const seat of quiet) assert.equal(!seat.byFire && Math.cos(seat.yaw) > 0.9, true); // the water is on the +z side
});

test("nothing solid stands where you step up to a seat", () => {
  for (const seat of seats) {
    for (const place of places.filter((one) => one.solid)) {
      assert.equal(Math.hypot(seat.front.x - place.x, seat.front.z - place.z) >= place.solid! + 0.35, true, `${seat.id} and ${place.id}`);
    }
  }
});

test("you are offered the nearest place, and none from far away", () => {
  for (const seat of seats) assert.equal(seatNear(seats, seat.front)?.id, seat.id);
  assert.equal(seatNear(seats, { x: fire.x + 40, z: fire.z }), null);
  assert.equal(seatNear(seats, { x: seats[0].x + REACH + 3, z: seats[0].z }), null);
  assert.equal(seatNear([], fire), null);
});

test("you sit only if you got there", () => {
  assert.equal(reached(seats[0], seats[0].front), true);
  assert.equal(reached(seats[0], { x: seats[0].front.x + 1, z: seats[0].front.z }), false);
});

test("the words fit the place", () => {
  assert.match(sitLine(seats.find((seat) => seat.byFire)!), /fire/);
  assert.doesNotMatch(sitLine(seats.find((seat) => !seat.byFire)!), /fire/);
});
