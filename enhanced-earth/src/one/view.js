// One World: keeps the view out of buildings. By Claude, 31 Dec 2026. MIT.
// Plain rules with no drawing, so any version (Unreal too) can use them. Positions are { x, y, z } in metres.
//   solidCells(points, index)      a coarse map of where a 3D piece is solid. Made once for each kind of piece, so an open roof or a doorway stays open.
//   clearTo(blocks, from, to)      how many metres of the line from -> to are clear.
//   clearView(blocks, floor)       .at(focus, want, dt)  where the camera goes: at `want` if nothing is in the way, else a little higher, else closer to the player.
//                                  Also far: metres from the player, and share: 1 is the usual distance. When it is small, look more straight at the player.
// A thin post does not move the view, unless the camera would stand in it.

const ACROSS = 40, STEP = 0.1, START = 0.4, GAP = 0.3, SIDE = 0.35, DEEP = 0.8, ROOM = 2, LIFTS = [0, 0.15, 0.3, 0.45], STEEP = 1.25;

/** points is x, y, z, x, y, z ... and index lists the corners of each triangle.
 * @param {ArrayLike<number>} points @param {ArrayLike<number> | null} [index] @param {number} [across] cells along the longest side */
export function solidCells(points, index = null, across = ACROSS) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < points.length; i += 1) { min[i % 3] = Math.min(min[i % 3], points[i]); max[i % 3] = Math.max(max[i % 3], points[i]); }
  const size = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / across || 1;
  const n = [0, 1, 2].map((k) => Math.floor((max[k] - min[k]) / size) + 1), full = new Uint8Array(n[0] * n[1] * n[2]), tops = new Float32Array(full.length).fill(-Infinity);
  const count = index ? index.length : points.length / 3, corner = (/** @type {number} */ i, /** @type {number} */ k) => points[(index ? index[i] : i) * 3 + k];
  for (let i = 0; i + 2 < count; i += 3) {
    const a = [0, 1, 2].map((k) => corner(i, k)), u = a.map((v, k) => corner(i + 1, k) - v), w = a.map((v, k) => corner(i + 2, k) - v);
    const long = Math.max(Math.hypot(...u), Math.hypot(...w), Math.hypot(...u.map((v, k) => v - w[k]))), parts = Math.max(1, Math.ceil(long / (size * 0.6)));
    for (let p = 0; p <= parts; p += 1) for (let q = 0; q <= parts - p; q += 1) {
      const [x, y, z] = a.map((v, k) => Math.min(n[k] - 1, Math.max(0, Math.floor((v + (u[k] * p + w[k] * q) / parts - min[k]) / size))));
      const at = (y * n[2] + z) * n[0] + x; full[at] = 1; tops[at] = Math.max(tops[at], a[1] + (u[1] * p + w[1] * q) / parts);
    }
  }
  // A closed shape, such as a rock or a thick post, is solid all through: what the open air around it can't reach, layer by layer, is filled.
  for (let y = 0; y < n[1]; y += 1) {
    const base = y * n[2] * n[0], air = new Uint8Array(n[0] * n[2]), todo = /** @type {number[]} */ ([]);
    const see = (/** @type {number} */ x, /** @type {number} */ z) => { const c = z * n[0] + x; if (x >= 0 && z >= 0 && x < n[0] && z < n[2] && !air[c] && !full[base + c]) { air[c] = 1; todo.push(c); } };
    for (let x = 0; x < n[0]; x += 1) { see(x, 0); see(x, n[2] - 1); }
    for (let z = 0; z < n[2]; z += 1) { see(0, z); see(n[0] - 1, z); }
    while (todo.length) { const c = /** @type {number} */ (todo.pop()), x = c % n[0], z = (c - x) / n[0]; see(x - 1, z); see(x + 1, z); see(x, z - 1); see(x, z + 1); }
    for (let c = 0; c < air.length; c += 1) if (!air[c]) full[base + c] = 1;
  }
  const reach = Math.hypot(Math.max(-min[0], max[0]), Math.max(-min[2], max[2]));
  return { min, size, n, full, tops, reach };
}

/** One piece where it stands. @param {any} cells @param {{ x: number, y: number, z: number, yaw: number, scale: number }} at */
export const blockAt = (cells, at) => ({ ...at, cells, cos: Math.cos(at.yaw), sin: Math.sin(at.yaw), reach: cells.reach * at.scale });

/** @param {any} b @param {number} x @param {number} y @param {number} z */
export function solidAt(b, x, y, z) {
  const { min, size, n, full } = b.cells, dx = x - b.x, dz = z - b.z;
  const i = Math.floor(((b.cos * dx - b.sin * dz) / b.scale - min[0]) / size), j = Math.floor(((y - b.y) / b.scale - min[1]) / size), k = Math.floor(((b.sin * dx + b.cos * dz) / b.scale - min[2]) / size);
  return i >= 0 && j >= 0 && k >= 0 && i < n[0] && j < n[1] && k < n[2] && full[(j * n[2] + k) * n[0] + i] === 1;
}

/** The highest top of a piece at a spot, between two heights, or -Infinity. @param {any} b @param {number} x @param {number} z @param {number} low @param {number} high */
export function topAt(b, x, z, low, high) {
  const { min, size, n, tops } = b.cells, dx = x - b.x, dz = z - b.z;
  const i = Math.floor(((b.cos * dx - b.sin * dz) / b.scale - min[0]) / size), k = Math.floor(((b.sin * dx + b.cos * dz) / b.scale - min[2]) / size);
  if (i < 0 || k < 0 || i >= n[0] || k >= n[2]) return -Infinity;
  for (let j = Math.min(n[1] - 1, Math.floor(((high - b.y) / b.scale - min[1]) / size)); j >= 0; j -= 1) { const y = b.y + tops[(j * n[2] + k) * n[0] + i] * b.scale; if (y <= high) { if (y >= low) return y; if (y > -Infinity) return -Infinity; } }
  return -Infinity;
}

/** @param {any[]} blocks @param {any} from @param {any} to @returns {number} */
export function clearTo(blocks, from, to) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, long = Math.hypot(dx, dy, dz), flat = Math.hypot(dx, dz) || 1;
  const near = blocks.filter((b) => Math.hypot(b.x - from.x, b.z - from.z) < b.reach + long + SIDE), sx = (-dz / flat) * SIDE, sz = (dx / flat) * SIDE;
  if (!near.length || long < START) return long;
  const hit = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => near.some((b) => solidAt(b, x, y, z));
  // Something wide is also there a little to the left or right. A wall can slant, so look somewhat nearer and further too.
  const wide = (/** @type {number} */ d) => { for (let e = Math.max(0, d - DEEP); e <= d + DEEP; e += STEP) { const x = from.x + (dx * e) / long, y = from.y + (dy * e) / long, z = from.z + (dz * e) / long; if (hit(x + sx, y, z + sz) || hit(x - sx, y, z - sz)) return true; } return false; };
  // The player may stand right against a wall: the first bit only counts once the line has come out of it.
  let out = false;
  for (let d = START; d <= long + GAP; d += STEP) {
    const x = from.x + (dx * d) / long, y = from.y + (dy * d) / long, z = from.z + (dz * d) / long;
    if (!hit(x, y, z)) { out = true; continue; }
    if (!out && d < START * 2) continue;
    if (d > long - GAP * 2 || wide(d)) return Math.min(long, Math.max(START, d - GAP));
  }
  return long;
}

/** @param {any[]} blocks @param {(x: number, z: number) => number} floor the lowest the camera may be at a spot */
export function clearView(blocks, floor) {
  let lift = 0, share = 1;
  const raise = (/** @type {any} */ f, /** @type {any} */ w, /** @type {number} */ up) => {
    const dx = w.x - f.x, dy = w.y - f.y, dz = w.z - f.z, long = Math.hypot(dx, dy, dz), flat = Math.hypot(dx, dz) || 1, tilt = Math.atan2(dy, flat), a = Math.max(tilt, Math.min(STEEP, tilt + up)), h = (Math.cos(a) * long) / flat;
    const x = f.x + dx * h, z = f.z + dz * h;
    return { x, y: Math.max(f.y + Math.sin(a) * long, floor(x, z)), z };
  };
  return {
    /** @param {any} focus @param {any} want @param {number} dt seconds since the last picture */
    at(focus, want, dt) {
      const full = Math.hypot(want.x - focus.x, want.y - focus.y, want.z - focus.z), enough = Math.min(ROOM, full);
      let best = 0, most = 0;
      for (const up of LIFTS) { const got = clearTo(blocks, focus, raise(focus, want, up)); if (got > most + 0.4 || (got >= enough && most < enough)) { most = got; best = up; } if (most >= enough) break; }
      lift += (best - lift) * Math.min(1, dt * 4);
      const spot = lift > 0.002 ? raise(focus, want, lift) : want, long = Math.hypot(spot.x - focus.x, spot.y - focus.y, spot.z - focus.z) || 1;
      const open = clearTo(blocks, focus, spot) / long;
      share += (open - share) * Math.min(1, dt * (open < share ? 22 : 2.5)); // in quickly, out gently
      if (share > 0.999) share = 1;
      const x = focus.x + (spot.x - focus.x) * share, z = focus.z + (spot.z - focus.z) * share;
      return { x, y: focus.y + (spot.y - focus.y) * share, z, far: long * share, share: Math.min(1, (long * share) / (full || 1)) };
    },
  };
}

/** The blocks for the pieces that village.js drew. @param {Record<string, any>} named @returns {any[]} */
export function blocksOf(named) {
  const made = new Map();
  return Object.entries(named).filter(([id]) => !id.endsWith("/sign")).map(([, m]) => {
    if (!made.has(m.geometry)) made.set(m.geometry, solidCells(m.geometry.attributes.position.array, m.geometry.index && m.geometry.index.array));
    return blockAt(made.get(m.geometry), { x: m.position.x, y: m.position.y, z: m.position.z, yaw: m.rotation.y, scale: m.scale.x });
  });
}
