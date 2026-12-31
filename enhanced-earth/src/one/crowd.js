// One World: nobody walks through anybody. By Claude, 31 Dec 2026. MIT.
// Plain rules with no drawing, so any version (Unreal too) can use them. people is one shared list of { x, z, still }, a person each; still is true for someone who is not walking.
//   roundPeople(walk, people, me)   the same walk(p, dx, dz) as before, and you also go round everyone but yourself. Only the one who walks gives way: nobody is ever pushed
//   among(step, people, me, p, goal, dt, wait)   one step of a walk to goal { x, z, r }. When a person is in the way or on the spot, it waits up to wait seconds instead of giving up.
//                                   Answers like follow in solid.js: the next spot, p itself while waiting, or null when the walk is over
//   keepUp(goal, them, p, dt)    a walk to someone who may be walking too: the goal moves with them. Answers how fast you may go, in metres a second. Beside them you go at their pace, and the walk ends when they stop
// A question with no movement, walk(p, 0, 0), is how solid.js plans a way. It sees only people who stand still, because the others will be gone.

export const SPACE = 0.55; // metres between the middles of two people
const EDGE = 1e-6, PATIENCE = 3, AGAIN = 0.4; // PATIENCE: seconds you wait for people in one walk. AGAIN: seconds between two looks

/** @param {(p: any, dx: number, dz: number) => any} walk the rule for the ground, water and round things @param {any[]} people @param {any} me your own entry in people
 * @returns {(p: any, dx: number, dz: number) => any} */
export function roundPeople(walk, people, me) {
  return (p, dx, dz) => {
    const asking = dx === 0 && dz === 0, near = people.filter((o) => o !== me && (!asking || o.still) && Math.hypot(o.x - p.x, o.z - p.z) < SPACE + Math.hypot(dx, dz) + 1);
    let q = walk(p, dx, dz); if (q === p || !near.length) return q;
    // Someone already this close, after a jump for example: you may only move apart from them.
    const room = (/** @type {any} */ o) => Math.min(SPACE, Math.hypot(o.x - p.x, o.z - p.z)), hit = (/** @type {any} */ at) => near.find((o) => Math.hypot(o.x - at.x, o.z - at.z) < (asking ? SPACE : room(o)) - EDGE);
    const o = hit(q); if (!o) return q;
    const far = Math.hypot(q.x - o.x, q.z - o.z); if (far < 1e-4) return p;
    const r = asking ? SPACE : room(o); q = walk({ x: o.x + ((q.x - o.x) / far) * r, z: o.z + ((q.z - o.z) / far) * r }, 0, 0);
    return hit(q) ? p : q; // between two people, or a person and a wall: stay where you are
  };
}

const by = (/** @type {any[]} */ people, /** @type {any} */ me, /** @type {any} */ at, /** @type {number} */ r) => people.some((o) => o !== me && Math.hypot(o.x - at.x, o.z - at.z) < r);

/** @param {() => any} step takes the step, for example with follow @param {any[]} people @param {any} me @param {any} p @param {any} goal @param {number} dt seconds @param {number} [wait] @returns {any} */
export function among(step, people, me, p, goal, dt, wait = PATIENCE) {
  if (goal.hold > 0) { goal.hold -= dt; return p; }
  const far = Math.hypot(goal.x - p.x, goal.z - p.z), taken = far >= goal.r && far < SPACE * 2 && by(people.filter((o) => o.still), me, goal, SPACE + goal.r), q = taken ? null : step();
  if (q || far < goal.r || !(taken || by(people, me, p, SPACE + 0.35)) || (goal.waited || 0) >= wait) return q;
  goal.waited = (goal.waited || 0) + AGAIN; goal.hold = AGAIN; goal.tries = goal.lost = goal.side = 0; goal.way = goal.best = undefined; // look again soon, with a new way
  return p;
}

export const SETTLED = 0.6; // seconds someone stands still before you count as having reached them
const BESIDE = 1.2, DRIFT = 0.6; // metres: how near you come while they walk, and how far they go before you look for a new way

/** Call it once a frame, before the step. A place never moves, so nothing changes for a walk to a place.
 * @param {any} goal { x, z, r }, new for each walk @param {{ x: number, z: number }} them where they are now @param {{ x: number, z: number }} p where you are @param {number} dt seconds @returns {number} */
export function keepUp(goal, them, p, dt) {
  const moved = Math.hypot(them.x - goal.x, them.z - goal.z), was = goal.quiet;
  if (moved > 1e-6) { goal.reach = goal.reach || goal.r; goal.quiet = 0; goal.pace = moved / dt; goal.drift = (goal.drift || 0) + moved; goal.x = them.x; goal.z = them.z; } else if (was === undefined) return Infinity; else { goal.quiet += dt; goal.pace = 0; }
  goal.since = (goal.since || 0) + dt; const walking = goal.quiet < SETTLED; goal.r = walking ? BESIDE : goal.reach;
  if ((goal.drift > DRIFT && goal.since > AGAIN) || (was < SETTLED && !walking)) { goal.drift = goal.since = goal.tries = goal.lost = goal.side = 0; goal.way = goal.best = undefined; }
  return walking && Math.hypot(goal.x - p.x, goal.z - p.z) < goal.reach ? goal.pace : Infinity;
}
