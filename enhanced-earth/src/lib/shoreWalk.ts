/** Walking on the shore: the same speed on every phone, "Ahead" goes where you look, and trees are solid. */
// Built by: Claude
import { ARRIVAL_PALMS, clampToBeach, shoreLandmarks } from "./shoreRules.ts";

export type Solid = { x: number; z: number; r: number };
export const SHORE_SPEED = 5.4;
export const SHORE_PALMS: readonly (readonly [number, number])[] = [
  [-21.2, 7.4], [-15.6, 8.0], [-10.2, 7.5], [-4.6, 8.1], [1.2, 7.6], [6.8, 8.2], [12.4, 7.5], [17.8, 8.0],
  [-23.0, 11.2], [21.6, 11.0], [-7.4, 10.6], [8.6, 10.4],
];
export const SHORE_HUTS: readonly (readonly [number, number])[] = [[-7.2, 6.4], [12.2, 6.6]];

const land = shoreLandmarks();
export const SHORE_SOLIDS: readonly Solid[] = [
  ...SHORE_PALMS.map(([x, z]) => ({ x, z, r: 0.75 })),
  ...SHORE_HUTS.map(([x, z]) => ({ x, z, r: 1.9 })),
  { x: land.fire.x, z: land.fire.z, r: 1.1 },
  { x: land.table.x, z: land.table.z, r: 1.3 },
  { x: 5.2, z: -2.4, r: 0.6 },
  ...ARRIVAL_PALMS.map((palm) => ({ x: palm.x, z: palm.z, r: 0.75 })),
];

export function isSolidAt(x: number, z: number, body = 0.3) {
  return SHORE_SOLIDS.some((solid) => Math.hypot(solid.x - x, solid.z - z) < solid.r + body);
}

/** keys: x is right, z is back. heading is where the camera looks, on the ground. eye is the camera's offset from the walker. */
export function stepShore(
  from: { x: number; z: number },
  keys: { x: number; z: number },
  heading: { x: number; z: number },
  seconds: number,
  eye: { x: number; z: number } = { x: 0, z: 0 },
) {
  const size = Math.hypot(keys.x, keys.z);
  const look = Math.hypot(heading.x, heading.z);
  if (!size || !look) return from;
  const fx = heading.x / look;
  const fz = heading.z / look;
  const reach = (SHORE_SPEED * Math.min(0.1, Math.max(0, seconds))) / size;
  let x = from.x + (-keys.z * fx - keys.x * fz) * reach;
  let z = from.z + (-keys.z * fz + keys.x * fx) * reach;
  for (const off of [{ x: 0, z: 0 }, eye]) {
    for (const solid of SHORE_SOLIDS) {
      const dx = x + off.x - solid.x;
      const dz = z + off.z - solid.z;
      const gap = Math.hypot(dx, dz);
      const keep = solid.r + 0.3;
      if (gap >= keep) continue;
      const push = gap > 0.001 ? (keep - gap) / gap : keep;
      x += (gap > 0.001 ? dx : 1) * push;
      z += (gap > 0.001 ? dz : 0) * push;
    }
  }
  return clampToBeach(x, z);
}
