// One World: nobody walks through walls, and a deck carries you. By Claude, 31 Dec 2026. MIT.
// Plain rules with no drawing, so any version (Unreal too) can use them. The blocks are the ones view.js makes from the 3D pieces.
//   standing(blocks, height, decks)   .floor(x, z)  how high your feet are: the ground, or the top of something low enough to step on, such as the deck of the Shared Table
//                                     .free(x, z)   true when a person can stand there without touching anything solid between knee and head
//   solidWalk(walk, free)             the same walk(p, dx, dz) as before, and you also slide along walls, or stay where you are.
//   wayTo(walk, free, p, goal)        the corners of a short way round everything to goal { x, z, r }, or [] when there is none
//   follow(walk, free, p, goal, k)    one step of k metres along that way. Used in place of stepTo from names.js, and gives the same answers: the next spot, or null
//   errand(walk, free, p, to, trip, dt)  someone else walking to a spot of their own, such as a builder going to the fire: { trip, speed, x, z, dx, dz }. Give the trip back each time
//   Anyone who starts inside something is led out by the shortest way, so nobody gets stuck.
import { stepTo } from "./names.js";
import { solidAt, topAt } from "./view.js";

const BODY = 0.25, STEP = 0.5, TALL = [0.28, 0.55, 0.85, 1.15, 1.45], AROUND = 8; // metres
const SLIDE = [0.4, 0.8, 1.2], OUT = 6, CELL = 0.5, MOST = 9000;

/** @param {any[]} blocks @param {(x: number, z: number) => number} height the ground @param {any[]} [decks] the blocks you may step onto: not boats, they move */
export function standing(blocks, height, decks = blocks) {
  const ring = Array.from({ length: AROUND }, (_, i) => [Math.cos((i * 2 * Math.PI) / AROUND) * BODY, Math.sin((i * 2 * Math.PI) / AROUND) * BODY]); ring.push([0, 0]);
  const near = (/** @type {any[]} */ list, /** @type {number} */ x, /** @type {number} */ z) => list.filter((b) => Math.hypot(b.x - x, b.z - z) < b.reach + BODY);
  const top = (/** @type {any[]} */ list, /** @type {number} */ x, /** @type {number} */ z) => { const y = height(x, z); return list.reduce((/** @type {number} */ m, b) => Math.max(m, topAt(b, x, z, y, y + STEP)), y); };
  return {
    floor: (/** @type {number} */ x, /** @type {number} */ z) => top(near(decks, x, z), x, z),
    free(/** @type {number} */ x, /** @type {number} */ z) {
      const by = near(blocks, x, z); if (!by.length) return true;
      const on = by.filter((b) => decks.includes(b)), y = Math.max(...ring.map(([dx, dz]) => top(on, x + dx, z + dz)));
      return !by.some((b) => ring.some(([dx, dz]) => TALL.some((up) => solidAt(b, x + dx, y + up, z + dz))));
    },
  };
}

/** walk is the rule for the ground, deep water and round things. It says where you end up, and gives p itself back when you can't move.
 * @param {(p: any, dx: number, dz: number) => any} walk @param {(x: number, z: number) => boolean} free
 * @returns {(p: any, dx: number, dz: number) => any} */
export function solidWalk(walk, free) {
  return (p, dx, dz) => {
    const k = Math.hypot(dx, dz), q = walk(p, dx, dz);
    if (q === p || k === 0) return q;
    if (!free(p.x, p.z)) { // inside something already: out by the nearest side
      for (let r = 0.1; r < OUT; r += 0.1) for (let i = 0; i < 24; i += 1) {
        const a = (i * Math.PI) / 12, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        if (!free(x, z) || walk({ x, z }, 0, 0).x !== x) continue;
        const s = r < 0.35 ? r : k; // the last bit in one go, or two equal ways out would pull you to and fro
        return { x: p.x + Math.cos(a) * s, z: p.z + Math.sin(a) * s };
      }
      return q;
    }
    if (free(q.x, q.z)) return q;
    for (const a of SLIDE) for (const side of [a, -a]) {
      const c = Math.cos(side), s = Math.sin(side), t = walk(p, (dx * c - dz * s) * c, (dx * s + dz * c) * c);
      if (t !== p && free(t.x, t.z)) return t;
    }
    return p;
  };
}

/** @param {(p: any, dx: number, dz: number) => any} walk the rule from solidWalk @param {(x: number, z: number) => boolean} free
 * @param {{ x: number, z: number }} p @param {{ x: number, z: number, r: number }} goal @returns {{ x: number, z: number }[]} */
export function wayTo(walk, free, p, goal) {
  const known = new Map(), key = (/** @type {number} */ i, /** @type {number} */ j) => i * 4096 + j, spot = (/** @type {number} */ i, /** @type {number} */ j) => ({ x: p.x + i * CELL, z: p.z + j * CELL });
  const open = (/** @type {any} */ q) => { const t = walk(q, 0, 0); return t !== q && Math.hypot(t.x - q.x, t.z - q.z) < 1e-6 && free(q.x, q.z); };
  const openAt = (/** @type {number} */ i, /** @type {number} */ j) => { const k = key(i, j); if (!known.has(k)) known.set(k, open(spot(i, j))); return known.get(k); };
  const line = (/** @type {any} */ a, /** @type {any} */ b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.15); for (let i = 1; i <= n; i += 1) if (!open({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n })) return false; return true; };
  const left = (/** @type {any} */ q) => Math.max(0, Math.hypot(goal.x - q.x, goal.z - q.z) - Math.max(goal.r, CELL * 1.5));
  const first = { i: 0, j: 0, far: 0, all: left(p), from: /** @type {any} */ (null) }, best = new Map([[0, 0]]), heap = [first];
  const put = (/** @type {any} */ o) => { let c = heap.push(o) - 1; while (c && heap[(c - 1) >> 1].all > o.all) { heap[c] = heap[(c - 1) >> 1]; c = (c - 1) >> 1; } heap[c] = o; };
  const take = () => { const top = heap[0], o = heap.pop(); if (heap.length && o) { let c = 0; for (;;) { let d = 2 * c + 1; if (d >= heap.length) break; if (d + 1 < heap.length && heap[d + 1].all < heap[d].all) d += 1; if (heap[d].all >= o.all) break; heap[c] = heap[d]; c = d; } heap[c] = o; } return top; };
  for (let n = 0; heap.length && n < MOST; n += 1) {
    const o = take(); if (o.far > (best.get(key(o.i, o.j)) ?? Infinity)) continue;
    if (left(spot(o.i, o.j)) === 0) {
      const all = []; for (let q = /** @type {any} */ (o); q; q = q.from) all.unshift(spot(q.i, q.j));
      const way = []; for (let a = 0; a < all.length - 1;) { let b = all.length - 1; while (b > a + 1 && !line(all[a], all[b])) b -= 1; way.push(all[b]); a = b; }
      return way;
    }
    for (let di = -1; di <= 1; di += 1) for (let dj = -1; dj <= 1; dj += 1) {
      if ((!di && !dj) || !openAt(o.i + di, o.j + dj) || (di && dj && (!openAt(o.i + di, o.j) || !openAt(o.i, o.j + dj)))) continue;
      const far = o.far + Math.hypot(di, dj) * CELL, k = key(o.i + di, o.j + dj);
      if (far < (best.get(k) ?? Infinity) - 1e-9) { best.set(k, far); put({ i: o.i + di, j: o.j + dj, far, all: far + left(spot(o.i + di, o.j + dj)), from: o }); }
    }
  }
  return [];
}

/** The goal remembers its way, so make a new one for each walk.
 * @param {(p: any, dx: number, dz: number) => any} walk @param {(x: number, z: number) => boolean} free @param {any} p @param {any} goal @param {number} k @returns {any} */
export function follow(walk, free, p, goal, k) {
  if (!goal.way && !free(p.x, p.z) && (goal.out = (goal.out || 0) + k) < OUT) return walk(p, k, 0); // led out first
  if (!goal.way) goal.way = wayTo(walk, free, p, goal).map((q) => ({ ...q, r: 0.2 }));
  while (goal.way.length) { // each corner is a small goal of its own
    if (Math.hypot(goal.x - p.x, goal.z - p.z) < goal.r) return null;
    const q = stepTo(walk, p, goal.way[0], Math.min(k, Math.max(0.02, Math.hypot(goal.way[0].x - p.x, goal.way[0].z - p.z))));
    if (q) return q;
    if (Math.hypot(goal.way[0].x - p.x, goal.way[0].z - p.z) >= goal.way[0].r) { goal.tries = (goal.tries || 0) + 1; goal.way = goal.tries < 4 ? wayTo(walk, free, p, goal).map((o) => ({ ...o, r: 0.2 })) : []; } else goal.way.shift();
  }
  return stepTo(walk, p, goal, k);
}

const THERE = 0.12, REST = 4; // metres from the spot, and seconds to wait before trying again when there is no way

/** Slows down at the end, and never cuts through anything on the last metre. dx and dz say which way they face.
 * @param {(p: any, dx: number, dz: number) => any} walk @param {(x: number, z: number) => boolean} free @param {{ x: number, z: number }} p @param {any} to the spot. A new object means a new trip
 * @param {any} trip @param {number} dt seconds @param {number} [top] metres a second @param {(step: () => any, goal: any, p: any) => any} [among] how to wait for people, see crowd.js @returns {{ trip: any, speed: number, x: number, z: number, dx: number, dz: number }} */
export function errand(walk, free, p, to, trip, dt, top = 3, among = (step) => step()) {
  const far = Math.hypot(to.x - p.x, to.z - p.z), now = trip && trip.to === to ? trip : { to, goal: null, rest: 0 }, still = { trip: now, speed: 0, x: p.x, z: p.z, dx: 0, dz: 0 };
  if (far <= THERE) { now.goal = null; return still; }
  if (now.rest > 0) { now.rest -= dt; return still; }
  if (!now.goal) now.goal = { x: to.x, z: to.z, r: THERE };
  const speed = Math.min(top, (now.goal.way && now.goal.way.length ? Math.max(1, far) : far) * 3), q = among(() => follow(walk, free, p, now.goal, Math.min(far, speed * dt)), now.goal, p);
  if (!q) { now.goal = null; now.rest = far < 1 ? Infinity : REST; return still; } // as near as anyone can stand is good enough
  if (q === p) return still; // waiting for someone
  return { trip: now, speed, x: q.x, z: q.z, dx: q.x - p.x, dz: q.z - p.z };
}
