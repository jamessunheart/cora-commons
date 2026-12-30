import assert from "node:assert/strict";
import test from "node:test";
import { clearNames, isTap, nameAt, stepTo } from "../../src/one/names.js";

const name = (id: string, x: number, y: number, d: number, w = 80) => ({ id, x, y, w, h: 24, d });
const ids = (list: { id: string }[]) => list.map((one) => one.id).sort();

test("when two names would cover each other, the nearer one keeps its spot and the other moves aside or up", () => {
  const put = clearNames([name("bench", 270, 340, 30), name("claude", 300, 350, 18), name("fire", 60, 350, 12), name("astra", 125, 345, 25)]);
  const spot = (id: string) => put.find((one) => one.id === id)!;
  assert.deepEqual([spot("claude").x, spot("claude").y], [300, 350]);
  assert.deepEqual([spot("astra").x, spot("astra").y], [149, 345]);
  assert.equal(spot("bench").x, 270);
  assert.ok(spot("bench").y <= 350 - 28);
});

test("a name waits when there is no room, and never jumps over the sign", () => {
  const pile = ["a", "b", "c", "d"].map((id, index) => name(id, 100, 100, 10 + index));
  assert.deepEqual(ids(clearNames(pile)), ["a", "b", "c"]);
  const sign = { left: 0, right: 300, top: 50, bottom: 72 };
  assert.deepEqual(ids(clearNames(pile, new Set(), [sign])), ["a"]);
  assert.deepEqual(clearNames([name("table", 100, 80, 20)], new Set(), [sign]), []);
});

test("a name already showing keeps its spot when two places are about as far away", () => {
  const list = [name("a", 100, 100, 20), name("b", 110, 100, 19)];
  const first = (before: Set<string>, all = list) => clearNames(all, before).find((one) => one.y === 100)?.id;
  assert.equal(first(new Set()), "b");
  assert.equal(first(new Set(["a"])), "a");
  assert.equal(first(new Set(["a"]), [name("a", 100, 100, 23), list[1]]), "b");
});

test("a finger just outside a name still finds it, and the closest name wins", () => {
  const shown = [name("up", 100, 100, 10), name("down", 100, 130, 10)];
  assert.equal(nameAt(shown, 100, 88)?.id, "up");
  assert.equal(nameAt(shown, 100, 112)?.id, "down");
  assert.equal(nameAt(shown, 148, 88)?.id, "up");
  assert.equal(nameAt(shown, 200, 88), null);
  assert.equal(nameAt(shown, 100, 200), null);
});

test("a drag or a long press is not a tap", () => {
  const from = { x: 10, y: 10, t: 0 };
  assert.equal(isTap(from, { x: 13, y: 12, t: 120 }), true);
  assert.equal(isTap(from, { x: 60, y: 10, t: 120 }), false);
  assert.equal(isTap(from, { x: 10, y: 10, t: 900 }), false);
  assert.equal(isTap(null, { x: 10, y: 10, t: 0 }), false);
});

type Spot = { x: number; z: number };
// Solid round things push you out, the way the village does it.
const field = (solids: number[][]) => (p: Spot, dx: number, dz: number) => {
  let x = p.x + dx, z = p.z + dz;
  for (const [a, b, r] of solids) { const q = Math.hypot(x - a, z - b); if (q < r && q > 1e-4) { x = a + ((x - a) / q) * r; z = b + ((z - b) / q) * r; } }
  return { x, z };
};
const walkTo = (walk: ReturnType<typeof field>, p: Spot, goal: { x: number; z: number; r: number }, k = 0.057) => {
  let far = 0;
  for (let i = 0; i < 20000; i += 1) { const q = stepTo(walk, p, goal, k); if (!q) return { p, far, there: Math.hypot(goal.x - p.x, goal.z - p.z) < goal.r }; far += Math.hypot(q.x - p.x, q.z - p.z); p = q; }
  throw new Error("still walking");
};

test("you walk round something that stands exactly in the way", () => {
  for (const k of [0.01, 0.057, 0.17]) {
    const end = walkTo(field([[5, 0, 1]]), { x: 0, z: 0 }, { x: 10, z: 0, r: 1 }, k);
    assert.equal(end.there, true);
    assert.ok(end.far < 12, `${k}: ${end.far}`);
  }
});

test("you stop, and do not walk for ever, when there is no way in", () => {
  const ring = Array.from({ length: 24 }, (_, i) => [10 + 3 * Math.cos((i * Math.PI) / 12), 3 * Math.sin((i * Math.PI) / 12), 0.8]);
  const end = walkTo(field(ring), { x: 0, z: 0 }, { x: 10, z: 0, r: 1 });
  assert.equal(end.there, false);
  assert.ok(end.far < 60, String(end.far));
  assert.equal(stepTo((p: Spot) => p, { x: 0, z: 0 }, { x: 5, z: 0, r: 1 }, 0.05), null);
});
