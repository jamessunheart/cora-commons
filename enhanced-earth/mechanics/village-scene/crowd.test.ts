import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { BUILDERS, drawBuilders } from "../../src/one/builders.js";
import { among, keepUp, roundPeople, SETTLED, SPACE } from "../../src/one/crowd.js";
import { errand, follow, solidWalk } from "../../src/one/solid.js";
import { person } from "../../src/one/window.js";

type Spot = { x: number; z: number };
type Someone = Spot & { still: boolean };
const open = (p: Spot, dx: number, dz: number) => ({ x: p.x + dx, z: p.z + dz }), clear = () => true;
const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** Everyone walks to their own spot at the same time. Returns the closest any two came, and who arrived. */
function stroll(starts: Spot[], goals: Spot[], free: (x: number, z: number) => boolean = clear, seconds = 40, dt = 1 / 60) {
  const people: Someone[] = starts.map((p) => ({ ...p, still: true })), walks = people.map((me) => solidWalk(roundPeople(open, people, me), free)), trips: any[] = [];
  let close = Infinity;
  for (let i = 0; i < seconds / dt; i += 1) {
    people.forEach((me, k) => { const g = errand(walks[k], free, { x: me.x, z: me.z }, goals[k], trips[k], dt, 3, (step: any, goal: any, p: any) => among(step, people, me, p, goal, dt, Infinity)); trips[k] = g.trip; me.still = !g.speed; me.x = g.x; me.z = g.z; });
    people.forEach((a, k) => people.slice(k + 1).forEach((b) => { close = Math.min(close, gap(a, b)); }));
  }
  return { close, there: people.map((p, k) => gap(p, goals[k]) <= 0.121), people };
}

test("two people who meet head-on both go round and both arrive", () => {
  for (const dt of [1 / 60, 1 / 30, 0.05]) for (const off of [0, 0.01, 0.2, -0.2, 0.5]) {
    const r = stroll([{ x: 0, z: 0 }, { x: 10, z: off }], [{ x: 10, z: 0 }, { x: 0, z: off }], clear, 15, dt);
    assert.ok(r.close > SPACE - 1e-4, `${dt} ${off} ${r.close}`); assert.deepEqual(r.there, [true, true], `${dt} ${off}`);
  }
});

test("seven people cross one circle: nobody passes through anybody and everyone arrives", () => {
  const ring = Array.from({ length: 7 }, (_, i) => ({ x: Math.cos((i * 2 * Math.PI) / 7) * 5, z: Math.sin((i * 2 * Math.PI) / 7) * 5 }));
  const r = stroll(ring, ring.map((p) => ({ x: -p.x, z: -p.z })));
  assert.ok(r.close > SPACE - 1e-4, String(r.close)); assert.ok(r.there.every(Boolean), String(r.there));
});

test("someone standing in your way is walked round, and is never moved", () => {
  const r = stroll([{ x: 0, z: 0 }, { x: 5, z: 0 }], [{ x: 10, z: 0 }, { x: 5, z: 0 }]);
  assert.ok(r.close > SPACE - 1e-4); assert.deepEqual(r.there, [true, true]); assert.deepEqual([r.people[1].x, r.people[1].z], [5, 0]);
});

test("a person who stands in a gate is waited for, and the walk goes on when they leave", () => {
  const gate = (x: number, z: number) => Math.abs(x - 5) > 0.3 || Math.abs(z) < 0.5, other: Someone = { x: 5, z: 0, still: true }, me: Someone = { x: 0, z: 0, still: true }, people = [other, me], walk = solidWalk(roundPeople(open, people, me), gate), to = { x: 10, z: 0 };
  let trip: any = null; const go = (n: number) => { for (let i = 0; i < n; i += 1) { const g = errand(walk, gate, { x: me.x, z: me.z }, to, trip, 1 / 60, 3, (step: any, goal: any, p: any) => among(step, people, me, p, goal, 1 / 60, Infinity)); trip = g.trip; me.x = g.x; me.z = g.z; assert.ok(gap(me, other) > SPACE - 1e-4); } };
  go(1200); assert.ok(me.x < 5, "not through them"); other.x = 20; go(1800); assert.ok(gap(me, to) <= 0.121, `${me.x} ${me.z}`);
});

test("when someone stands on your spot you wait beside it, and take it when they go", () => {
  const other: Someone = { x: 5, z: 0, still: true }, me: Someone = { x: 0, z: 0, still: true }, people = [other, me], walk = solidWalk(roundPeople(open, people, me), clear), to = { x: 5, z: 0 };
  let trip: any = null, way = 0; const go = (n: number) => { way = 0; for (let i = 0; i < n; i += 1) { const g = errand(walk, clear, { x: me.x, z: me.z }, to, trip, 1 / 60, 3, (step: any, goal: any, p: any) => among(step, people, me, p, goal, 1 / 60, Infinity)); trip = g.trip; way += gap(me, g); me.x = g.x; me.z = g.z; } };
  go(600); assert.ok(gap(me, to) < SPACE * 2 && way < 5, "no walking in circles"); go(600); assert.equal(way, 0, "they stand still while they wait");
  other.x = 20; go(300); assert.ok(gap(me, to) <= 0.121);
});

test("you give up after a few seconds, so you are never left on a walk that can not end", () => {
  const people: Someone[] = [{ x: 5, z: 0, still: true }, { x: 0, z: 0, still: true }], walk = solidWalk(roundPeople(open, people, people[1]), clear), goal = { x: 5, z: 0, r: 0.2 }; let p: any = { x: 0, z: 0 }, t = 0;
  for (; t < 30; t += 1 / 60) { const q = among(() => follow(walk, clear, p, goal, 0.05), people, people[1], p, goal, 1 / 60); if (!q) break; p = q; people[1].x = p.x; people[1].z = p.z; }
  assert.ok(t < 8, String(t));
});

test("already too close: you can always walk away, and never further in", () => {
  const people: Someone[] = [{ x: 0, z: 0, still: true }, { x: 0.2, z: 0, still: true }], walk = roundPeople(open, people, people[1]);
  assert.ok(walk(people[1], 0.05, 0).x > 0.24); assert.ok(gap(walk(people[1], -0.05, 0), people[0]) > 0.2 - 1e-5);
});

test("the builders keep out of the player's way and out of each other's", () => {
  const places = BUILDERS.map((b, i) => ({ id: b.place, x: i * 5, z: 0, yaw: 0 })), player: Someone = { x: 6, z: -4.2, still: true }, people: Someone[] = [player];
  const v: any = { group: new THREE.Group(), height: () => 1, update: (_: number) => {}, walk: open, body: { free: clear, floor: () => 1, also: [], people }, data: { places } };
  const team = drawBuilders({ THREE, village: v, person }), all = Object.values(team.all as Record<string, any>), at = (o: any) => ({ x: o.body.position.x, z: o.body.position.z });
  assert.equal(people.length, 4);
  let t = 0; const run = (s: number) => { for (const end = t + s; t < end; ) { t += 1 / 30; v.update(t); const spots = [player, ...all.map(at)]; spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => assert.ok(gap(a, b) > SPACE - 1e-4, `${gap(a, b)}`))); } };
  for (let i = 0; i < 4; i += 1) { team.gather(i % 2 ? null : BUILDERS.map((b) => b.id), { x: 5, z: -8 }); run(i % 2 ? 20 : 1.5); }
  for (const o of all) assert.ok(gap(at(o), o.home) <= 0.121); assert.deepEqual([player.x, player.z], [6, -4.2]);
});

/** A walk to someone, step by step as in window.js. them(t) says where they are. Returns when it ended, how far away, and the longest step in metres a second. */
function seek(them: (t: number) => Spot, free: (x: number, z: number) => boolean = clear, dt = 1 / 30, seconds = 60) {
  const other: Someone = { ...them(0), still: true }, me: Someone = { x: 0, z: 0, still: true }, people = [other, me], walk = solidWalk(roundPeople(open, people, me), free), goal: any = { ...them(0), r: 2.5 };
  let t = 0, p: any = { x: 0, z: 0 }, top = 0, close = Infinity;
  for (; t < seconds; t += dt) {
    const fast = Math.min(3.4, keepUp(goal, other, p, dt)), q: any = (fast < 0.05 ? p : among(() => follow(walk, free, p, goal, fast * dt), people, me, p, goal, dt)) || (goal.quiet < SETTLED ? p : null);
    if (!q) return { t, far: gap(p, other), top, close, ended: true };
    top = Math.max(top, gap(p, q) / dt); me.still = q === p; p = q; me.x = p.x; me.z = p.z; assert.ok(free(p.x, p.z));
    const next = them(t); other.still = gap(other, next) === 0; other.x = next.x; other.z = next.z; close = Math.min(close, gap(p, other));
  }
  return { t, far: gap(p, other), top, close, ended: false };
}

test("a walk to someone who walks away ends beside them, not where they were", () => {
  for (const dt of [1 / 60, 1 / 30, 0.05]) {
    const r = seek((t) => ({ x: 6 + Math.min(12, t * 3), z: Math.min(9, t * 2) }), clear, dt);
    assert.ok(r.ended && r.far < 2.5, `${dt} ${JSON.stringify(r)}`); assert.ok(r.t > 4.5, "not before they stop"); assert.ok(r.top < 3.41, String(r.top));
  }
});

test("someone who sets off round a wall is followed round it", () => {
  const wall = (x: number, z: number) => !(Math.abs(x - 4) < 0.45 && Math.abs(z) < 3), legs = [{ x: 2.8, z: 0 }, { x: 2.8, z: 4 }, { x: 6, z: 4 }, { x: 6, z: -1 }];
  const them = (t: number) => { let left = Math.max(0, t - 0.5) * 2.5; for (let i = 1; i < legs.length; i += 1) { const a = legs[i - 1], b = legs[i], d = gap(a, b); if (left < d) return { x: a.x + ((b.x - a.x) * left) / d, z: a.z + ((b.z - a.z) * left) / d }; left -= d; } return legs[3]; };
  const r = seek((t) => (t < 0.5 ? { x: 2.8, z: 0 } : them(t)), wall); assert.ok(r.ended && r.far < 2.5, JSON.stringify(r));
});

test("someone who comes toward you is met, and nobody passes through anybody", () => {
  for (const off of [0, 0.1, -0.4]) {
    const other: Someone = { x: 12, z: off, still: true }, me: Someone = { x: 0, z: 0, still: true }, people = [other, me], theirs = solidWalk(roundPeople(open, people, other), clear), mine = solidWalk(roundPeople(open, people, me), clear), goal: any = { x: 12, z: off, r: 2.5 }, to = { x: -4, z: 0 };
    let trip: any = null, p: any = { x: 0, z: 0 }, ended = false;
    for (let i = 0; i < 900 && !ended; i += 1) {
      const fast = Math.min(3.4, keepUp(goal, other, p, 1 / 30)), q: any = (fast < 0.05 ? p : among(() => follow(mine, clear, p, goal, fast / 30), people, me, p, goal, 1 / 30)) || (goal.quiet < SETTLED ? p : null);
      ended = !q; if (q) { me.still = q === p; p = q; me.x = p.x; me.z = p.z; }
      const g = errand(theirs, clear, { x: other.x, z: other.z }, to, trip, 1 / 30, 3, (step: any, goal: any, p: any) => among(step, people, other, p, goal, 1 / 30, Infinity)); trip = g.trip; other.still = !g.speed; other.x = g.x; other.z = g.z;
      assert.ok(gap(me, other) > SPACE - 1e-4, `${off} ${gap(me, other)}`);
    }
    assert.ok(ended && gap(me, other) < 2.5 && gap(other, to) <= 0.121, `${off} ${ended} ${gap(me, other)}`);
  }
});

test("someone who never stops: you stay beside them at their pace, and never run ahead", () => {
  const r = seek((t) => ({ x: Math.cos(t / 5) * 8, z: Math.sin(t / 5) * 8 }), clear, 1 / 30, 40); assert.ok(!r.ended && r.far < 2.6, JSON.stringify(r));
});

test("a walk to a place is just as before", () => {
  const goal: any = { x: 5, z: 0, r: 2 }; for (let i = 0; i < 100; i += 1) assert.equal(keepUp(goal, { x: 5, z: 0 }, { x: 0, z: 0 }, 1 / 60), Infinity);
  assert.deepEqual(goal, { x: 5, z: 0, r: 2 });
});
