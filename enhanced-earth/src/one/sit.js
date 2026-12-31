// One World: sitting down. By Claude, 30 Dec 2026. MIT.
// Every bench in the shared scene file has two places to sit. Benches round a fire face the fire; the others look the way the bench faces.
// The top half is plain rules with no drawing, so any version (Unreal too) can use them. sitPose at the end bends the web figure.

export const REACH = 3.3, SEAT_HEIGHT = 0.54; // metres: how near you must be to be offered a place, and the top of the bench
const SIDE = 0.5, FRONT = 1.2, ROUND_THE_FIRE = 5, THERE = 0.6;

/** Every place to sit: { id, bench, x, z, yaw, front: { x, z } }. You walk to front, and from there onto the seat.
 * @param {any[]} places the places in village.scene.json @returns {any[]} */
export function seatsOf(places) {
  const fires = places.filter((p) => p.asset === "fire-circle");
  return places.filter((p) => p.asset === "log-bench").flatMap((b) => {
    let fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    const fire = fires.find((f) => Math.hypot(f.x - b.x, f.z - b.z) < ROUND_THE_FIRE);
    if (fire && fx * (fire.x - b.x) + fz * (fire.z - b.z) < 0) { fx = -fx; fz = -fz; }
    return [-SIDE, SIDE].map((k, i) => {
      const x = b.x + Math.cos(b.yaw) * k, z = b.z - Math.sin(b.yaw) * k;
      return { id: `${b.id}/seat-${i + 1}`, bench: b.id, byFire: Boolean(fire), x, z, yaw: Math.atan2(fx, fz), front: { x: x + fx * FRONT, z: z + fz * FRONT } };
    });
  });
}

/** The nearest place to sit from where you stand, or null when none is in reach.
 * @param {any[]} seats @param {{ x: number, z: number }} at @returns {any} */
export function seatNear(seats, at) {
  let best = null, far = REACH;
  for (const s of seats) { const d = Math.hypot(s.x - at.x, s.z - at.z); if (d < far) { far = d; best = s; } }
  return best;
}

/** You sit only if you really got to the front of the seat. If something was in the way, you stay standing. */
export const reached = (seat, at) => Math.hypot(seat.front.x - at.x, seat.front.z - at.z) < THERE;

/** What the guide says while you sit. */
export const sitLine = (seat) => seat.byFire ? "You are sitting by the fire. Stay as long as you like." : "You are sitting. Nothing is asked of you.";

/** Bends the figure from person() in window.js. k = 0 stands, k = 1 sits. Call it after the walking step.
 * @param {any} T @param {any} man @param {number} k */
export function sitPose(T, man, k) {
  const [la, ra, ll, rl] = man.children.filter((o) => o.isGroup), mix = (a, b) => a + (b - a) * k;
  if (!man.userData.knees) man.userData.knees = [ll, rl].map((leg) => { // the shin and foot move into a knee, once
    const knee = new T.Group(), low = leg.children.slice(1); knee.position.y = -0.4;
    for (const o of low) { o.position.y += 0.4; knee.add(o); }
    leg.add(knee); return knee;
  });
  for (const leg of [ll, rl]) leg.rotation.x = mix(leg.rotation.x, -1.13);
  for (const knee of man.userData.knees) knee.rotation.x = 1.13 * k;
  for (const arm of [la, ra]) arm.rotation.x = mix(arm.rotation.x, -0.62);
}
/** How far the figure's feet go below the ground it would stand on, so its hips rest on the bench. */
export const SIT_DROP = 0.82 - SEAT_HEIGHT - 0.09;
