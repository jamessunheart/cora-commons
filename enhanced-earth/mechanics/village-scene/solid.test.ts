import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { follow, solidWalk, standing, wayTo } from "../../src/one/solid.js";
import { blockAt, solidCells, topAt } from "../../src/one/view.js";

type Spot = { x: number; z: number };
const piece = (geo: THREE.BufferGeometry, x: number, z: number, yaw = 0) => blockAt(solidCells(geo.attributes.position.array, geo.index!.array), { x, y: 0, z, yaw, scale: 1 });
const box = (w: number, h: number, d: number, x = 0, z = 0, yaw = 0, up = 0) => piece(new THREE.BoxGeometry(w, h, d).translate(0, up + h / 2, 0), x, z, yaw);
const flat = () => 0, open = (p: Spot, dx: number, dz: number) => ({ x: p.x + dx, z: p.z + dz });
const world = (blocks: any[], decks?: any[]) => { const s = standing(blocks, flat, decks); return { ...s, walk: solidWalk(open, s.free) }; };
const hold = (walk: any, p: Spot, dx: number, dz: number, n: number, each = (_: Spot) => {}) => { for (let i = 0; i < n; i += 1) { p = walk(p, dx, dz); each(p); } return p; };

test("you can't walk into a square building, not even its corners", () => {
  const { free, walk } = world([box(6, 5, 6, 0, 0, 0.3)]);
  for (let i = 0; i < 48; i += 1) {
    const a = (i / 48) * Math.PI * 2, k = 0.06;
    const end = hold(walk, { x: Math.sin(a) * 8, z: Math.cos(a) * 8 }, -Math.sin(a) * k, -Math.cos(a) * k, 200, (p) => assert.ok(free(p.x, p.z), `${i}`));
    assert.ok(Math.hypot(end.x, end.z) > 3, `${i}`);
  }
});

test("you slide along a wall when you walk into it at a slant", () => {
  const { walk } = world([box(20, 4, 0.4)]);
  const end = hold(walk, { x: -5, z: 1 }, 0.04, -0.04, 100);
  assert.ok(end.x > -2 && end.z > 0.3, `${end.x} ${end.z}`);
});

test("where nothing is near, and in deep water, the old rule decides", () => {
  const { free } = world([box(2, 2, 2)]), p = { x: 9, z: 9 };
  assert.deepEqual(solidWalk(open, free)(p, 0.05, 0), { x: 9.05, z: 9 });
  assert.equal(solidWalk((q: Spot) => q, free)(p, 0.05, 0), p);
});

test("a roof does not stop you, a post does", () => {
  const { free } = world([box(6, 0.4, 6, 0, 0, 0, 2.4), box(0.3, 2.4, 0.3, 2, 2)]);
  assert.equal(free(0, 0), true);
  assert.equal(free(2, 2.2), false);
});

test("a low deck carries you, a stool on it is in the way, and a boat is not a deck", () => {
  const deck = box(6, 0.4, 6), stool = box(0.4, 0.8, 0.4, 1, 0), { floor, free, walk } = world([deck, stool]);
  assert.ok(Math.abs(floor(-1, 0) - 0.4) < 1e-5 && floor(5, 0) === 0);
  assert.equal(topAt(deck, 0, 0, 0, 0.3), -Infinity);
  assert.equal(free(-1, 0) && free(3.05, 0), true);
  assert.equal(free(1, 0), false);
  assert.ok(hold(walk, { x: -5, z: 2 }, 0.06, 0, 100).x > 0.9);
  const wall = box(6, 1, 6);
  assert.equal(world([wall]).floor(0, 0), 0);
  assert.equal(world([deck], []).floor(0, 0), 0);
});

test("if you start inside something you come out, and stay out", () => {
  const { free, walk } = world([box(3, 4, 3)]);
  const end = hold(walk, { x: 1.4, z: 0.2 }, 0.05, 0, 60);
  assert.equal(free(end.x, end.z), true);
});

test("a tap on a name brings you round a wall with a dead end, at any speed", () => {
  // A pocket that opens towards you: walking straight at the goal ends inside it.
  const { free, walk } = world([box(0.4, 3, 8, 3, 0), box(5, 3, 0.4, 0.6, 4), box(5, 3, 0.4, 0.6, -4)]);
  for (const k of [0.03, 0.06, 0.17]) {
    let p: any = { x: 0, z: 0 }, far = 0; const goal = { x: 9, z: 0, r: 1 };
    for (let i = 0; i < 5000; i += 1) { const q = follow(walk, free, p, goal, k); if (!q) break; far += Math.hypot(q.x - p.x, q.z - p.z); p = q; assert.ok(free(p.x, p.z)); }
    assert.ok(Math.hypot(9 - p.x, p.z) < 1, `${k}: ${p.x} ${p.z}`);
    assert.ok(far < 20, `${far}`);
  }
});

test("when there is no way in, you stop instead of walking for ever", () => {
  const { free, walk } = world([box(6, 3, 6, 9, 0)]), goal = { x: 9, z: 0, r: 1 };
  const pond = (p: Spot, dx: number, dz: number) => { const x = p.x + dx, z = p.z + dz; return Math.hypot(x, z) > 20 ? p : { x, z }; }, there = solidWalk(pond, free);
  assert.deepEqual(wayTo(there, free, { x: 0, z: 0 }, goal), []);
  let p: any = { x: 0, z: 0 }, n = 0; for (; n < 5000; n += 1) { const q = follow(there, free, p, goal, 0.06); if (!q) break; p = q; }
  assert.ok(n < 5000); assert.ok(walk);
});
