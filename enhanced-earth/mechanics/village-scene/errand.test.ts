import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { BUILDERS, BY_BENCH, drawBuilders, inFrame } from "../../src/one/builders.js";
import { errand, solidWalk } from "../../src/one/solid.js";
import { person } from "../../src/one/window.js";

type Spot = { x: number; z: number };
const open = (p: Spot, dx: number, dz: number) => ({ x: p.x + dx, z: p.z + dz });
const wall = (x: number, z: number) => !(Math.abs(x - 4) < 0.45 && Math.abs(z) < 3); // a wall 6 metres long, across the way

test("a walk to a spot goes round a wall and ends on the spot, at any frame rate", () => {
  const walk = solidWalk(open, wall);
  for (const dt of [1 / 60, 1 / 30, 0.05]) {
    let p: any = { x: 0, z: 0 }, trip: any = null, moving = 0; const to = { x: 4.7, z: 0 }; // the last metre lies behind the wall
    for (let i = 0; i < 20 / dt; i += 1) { const g = errand(walk, wall, p, to, trip, dt); trip = g.trip; p = { x: g.x, z: g.z }; moving = g.speed; assert.ok(wall(p.x, p.z), `${p.x} ${p.z}`); }
    assert.ok(Math.hypot(p.x - to.x, p.z - to.z) <= 0.12 && moving === 0, `${dt}: ${p.x} ${p.z}`);
  }
});

test("a spot nobody can stand on: they stop beside it and rest, instead of walking on the spot", () => {
  const post = (x: number, z: number) => Math.hypot(x - 5, z) > 0.6, walk = solidWalk(open, post), to = { x: 5, z: 0 };
  let p: any = { x: 0, z: 0 }, trip: any = null, last = 1;
  for (let i = 0; i < 1800; i += 1) { const g = errand(walk, post, p, to, trip, 1 / 60); trip = g.trip; p = { x: g.x, z: g.z }; last = g.speed; assert.ok(post(p.x, p.z)); }
  assert.ok(last === 0 && Math.hypot(p.x - 5, p.z) < 1, `${last} ${p.x} ${p.z}`);
});

test("a new spot starts a new walk, also while still under way", () => {
  let p: any = { x: 0, z: 0 }, trip: any = null; const go = (to: Spot, n: number) => { for (let i = 0; i < n; i += 1) { const g = errand(open, () => true, p, to, trip, 1 / 60); trip = g.trip; p = { x: g.x, z: g.z }; } };
  go({ x: 9, z: 0 }, 60); assert.ok(p.x > 2 && p.x < 4);
  go({ x: 0, z: 0 }, 600); assert.ok(Math.hypot(p.x, p.z) <= 0.12);
});

test("the bench and frame are in front of the builder, and turn with them", () => {
  const at = { x: 2, z: -1, yaw: 0.8 }, ahead = (d: number) => [2 + Math.sin(0.8) * d, -1 + Math.cos(0.8) * d] as const;
  assert.equal(inFrame(at, 2, -1), false, "the builder's own spot stays free");
  assert.equal(inFrame(at, ...ahead(0.8)) && inFrame(at, ...ahead(2.4)), true);
  assert.equal(inFrame(at, ...ahead(-1)) || inFrame(at, ...ahead(4)), false);
});

function village() {
  const places = BUILDERS.map((b, i) => ({ id: b.place, x: i * 5, z: 0, yaw: 0 })), rounds = places.map((p) => [p.x, p.z]), also: ((x: number, z: number) => boolean)[] = [];
  const walk = (p: Spot, dx: number, dz: number, own?: Spot) => { let x = p.x + dx, z = p.z + dz; for (const [a, b] of rounds) { if (own && a === own.x && b === own.z) continue; const q = Math.hypot(x - a, z - b); if (q < 0.85 && q > 1e-4) { x = a + ((x - a) / q) * 0.85; z = b + ((z - b) / q) * 0.85; } } return { x, z }; };
  const free = (x: number, z: number) => !(Math.abs(z + 4) < 0.45 && Math.abs(x - 5) < 6) && !also.some((hit) => hit(x, z)); // a long wall between their spots and the fire
  return { group: new THREE.Group(), height: () => 1, update: (_: number) => {}, walk, body: { free, floor: (_x: number, z: number) => (z < -7 ? 1.4 : 1), also }, data: { places } };
}

test("builders walk to the fire and home again without passing through a wall, a frame or each other's spots", () => {
  const v = village(), team = drawBuilders({ THREE, village: v, person }), all = team.all as Record<string, any>, fire = { x: 5, z: -8 };
  BUILDERS.forEach((b) => team.set(b.id, "building"));
  let t = 0; const run = (seconds: number) => { for (const end = t + seconds; t < end; ) { t += 1 / 30; v.update(t); for (const o of Object.values(all)) { const p = o.body.position; assert.ok(v.body.free(p.x, p.z), `${p.x} ${p.z}`); assert.ok(Object.values(all).every((q) => q === o || Math.hypot(q.home.x - p.x, q.home.z - p.z) > 0.8)); } } };
  team.gather(BUILDERS.map((b) => b.id), fire); run(20);
  for (const o of Object.values(all)) assert.ok(Math.abs(Math.hypot(o.body.position.x - 5, o.body.position.z + 8) - 2.05) < 0.13 && o.spot.x === o.body.position.x);
  assert.ok(Object.values(all).some((o) => o.body.position.y === 1.4), "a deck carries them");
  team.gather(null); run(20);
  for (const o of Object.values(all)) assert.ok(Math.hypot(o.body.position.x - o.home.x, o.body.position.z - o.home.z) <= 0.12);
});

test("the frame is solid only while it stands there", () => {
  const v = village(), team = drawBuilders({ THREE, village: v, person });
  assert.equal(v.body.free(0, 2.4), true);
  team.set("claude", "paused"); assert.equal(v.body.free(0, 2.4), false);
  team.set("claude", "quiet"); assert.equal(v.body.free(0, 2.4), true);
});

test("spots in front of a bench are clear of the bench and of the fire", () => {
  assert.ok(BY_BENCH > 1.2 + 0.35 && BY_BENCH < 2.97 - 0.7 - 0.35);
});
