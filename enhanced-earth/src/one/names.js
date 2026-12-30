// One World: the names you see in the village, tapping one, and walking there. By Claude, 30 Dec 2026. MIT.
// Plain rules with no drawing, so any version (Unreal too) can use them.
//   clearNames(list, before, keepOff)  which names to show, and where, so none cover each other. The nearest keeps its spot, the next moves a little aside or up, or waits.
//   nameAt(shown, x, y)       the name under a finger, or null.   isTap(from, to)  a tap, and not a drag to look around.
//   stepTo(walk, p, goal, k)  one step of k metres toward goal { x, z, r }, round anything in the way.

const GAP = 4, UP = 2, ASIDE = 24, TALL = 24, FINGER = 22;

const box = (o) => ({ left: o.x - o.w / 2, right: o.x + o.w / 2, top: o.y - (o.h || TALL), bottom: o.y });
const meet = (a, b) => a.left < b.right + GAP && a.right > b.left - GAP && a.top < b.bottom + GAP && a.bottom > b.top - GAP;

/** Each item is { id, x, y, w, h, d }: x is the middle of the name, y its lower edge, in pixels. d is how far away the place is, in metres.
 * before holds the ids that were showing a moment ago, so names don't blink. keepOff holds { left, right, top, bottom } areas to leave clear, such as the sign.
 * @param {any[]} list @param {Set<string>} [before] @param {any[]} [keepOff] @returns {any[]} */
export function clearNames(list, before = new Set(), keepOff = []) {
  const near = (o) => o.d - (before.has(o.id) ? 2 : 0), put = [];
  for (const o of [...list].sort((a, b) => near(a) - near(b) || (a.id < b.id ? -1 : 1))) {
    // Aside first, then a row up. Never past a clear area: a name on the far side of the sign would point at nothing.
    const free = (at) => !put.some((q) => meet(box(at), box(q))) && !keepOff.some((q) => meet(box(at), q));
    for (let row = 0; row <= UP; row += 1) {
      const y = o.y - row * ((o.h || TALL) + GAP + 1);
      if (keepOff.some((q) => meet(box({ ...o, y }), q))) break;
      const at = [0, ASIDE, -ASIDE].map((side) => ({ ...o, x: o.x + side, y })).find(free);
      if (at) { put.push(at); break; }
    }
  }
  return put;
}

/** A finger is wider than a name is tall, so each name can be tapped a little outside its edges. The closest name wins.
 * @param {any[]} shown @param {number} x @param {number} y @returns {any} */
export function nameAt(shown, x, y) {
  let best = null, far = Infinity;
  for (const o of shown) {
    const b = box(o), cy = (b.top + b.bottom) / 2;
    const dx = Math.max(b.left - x, 0, x - b.right), dy = Math.abs(y - cy);
    if (dx > 10 || dy > FINGER) continue;
    const d = Math.hypot(dx, dy);
    if (d < far) { far = d; best = o; }
  }
  return best;
}

/** from and to are { x, y, t }, with t in milliseconds. */
export const isTap = (from, to) => Boolean(from) && Math.hypot(to.x - from.x, to.y - from.y) < 10 && to.t - from.t < 600;

const TURNS = [0.6, 1.1, 1.6, 2.1], GIVE_UP = 9;

/** walk(p, dx, dz) says where you end up. The goal remembers which way round it is going, so make a new one for each walk.
 * Returns the next spot, or null when you are there or when 9 metres of walking has brought you no closer.
 * @param {(p: any, dx: number, dz: number) => any} walk @param {any} p @param {any} goal @param {number} k @returns {any} */
export function stepTo(walk, p, goal, k) {
  const gap = (q) => Math.hypot(goal.x - q.x, goal.z - q.z), d = gap(p);
  if (d < goal.r) return null;
  if (goal.best === undefined || d < goal.best - 0.05) { goal.best = d; goal.lost = 0; } else goal.lost += k;
  if (goal.lost > GIVE_UP) return null;
  const ux = (goal.x - p.x) / d, uz = (goal.z - p.z) / d;
  const go = (a) => { const c = Math.cos(a), s = Math.sin(a), q = walk(p, (ux * c - uz * s) * k, (ux * s + uz * c) * k); return { q, moved: Math.hypot(q.x - p.x, q.z - p.z), won: d - gap(q) }; };
  const ahead = go(0);
  // Going round something: stay on the same side until the way ahead is properly open again.
  if (ahead.won > k * (goal.side ? 0.9 : 0.5)) { goal.side = 0; return { x: ahead.q.x, z: ahead.q.z }; }
  const round = (side) => { for (const a of TURNS) { const t = go(a * side); if (t.moved > k * 0.6) return t; } return null; };
  if (!goal.side) { const l = round(1), r = round(-1); goal.side = !r || (l && l.won >= r.won) ? 1 : -1; }
  const t = round(goal.side) || round((goal.side = -goal.side));
  return t && { x: t.q.x, z: t.q.z };
}
