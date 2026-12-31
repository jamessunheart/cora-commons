// One World: tree and palm trunks are solid, and trees no longer hide you. By Claude, 31 Dec 2026. MIT.
//   trunkAt(points, index, low, high)   where the trunk of a 3D piece is between two heights: { x, z, r }, or null. A palm leans, so this is not its middle.
//   trunkSpots(trunk, list)             the same trunk for each copy { x, z, s, yaw }: round things [x, z, r] for the walking rule in village.js
//   hides(eye, body, p)                 0 to 1: how much of a trunk or leaf at p to leave out, because it stands between the view and you. p, eye and body are { x, y, z } in metres
//   seeThrough(T, group)                draws what village.js named "trunks", "palms" and "leaves" by that rule. Call .at(body) for each picture, or .at(null) for the agreed camera spots
// The first three are plain rules with no drawing, so any version (Unreal too) can use them. Shadows stay whole.

const WIDE = 1.15, SOFT = 0.45, NEAR = 0.25, KEEP = 0.12, DOWN = 0.4; // metres at your body, the soft edge, metres beside the camera, and the share that always stays, so you still see faintly that a tree is there. Below you the opening is longer (1 / DOWN), or you seem to stand on a stump

/** @param {ArrayLike<number>} points x, y, z ... @param {ArrayLike<number> | null} index @param {number} low @param {number} high @returns {{ x: number, z: number, r: number } | null} */
export function trunkAt(points, index, low, high) {
  const xs = /** @type {number[]} */ ([]), zs = /** @type {number[]} */ ([]), count = index ? index.length : points.length / 3, at = (/** @type {number} */ i) => (index ? index[i] : i) * 3;
  for (let i = 0; i + 2 < count; i += 3) for (let k = 0; k < 3; k += 1) {
    const a = at(i + k), b = at(i + ((k + 1) % 3)), ya = points[a + 1], yb = points[b + 1];
    for (let h = 0; h <= 4; h += 1) {
      const y = low + ((high - low) * h) / 4; if ((ya < y) === (yb < y)) continue; // this edge does not cross that height
      const t = (y - ya) / (yb - ya); xs.push(points[a] + (points[b] - points[a]) * t); zs.push(points[a + 2] + (points[b + 2] - points[a + 2]) * t);
    }
  }
  if (!xs.length) return null;
  const x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2;
  return { x, z, r: Math.max(...xs.map((v, i) => Math.hypot(v - x, zs[i] - z))) };
}

/** @param {{ x: number, z: number, r: number } | null} trunk @param {{ x: number, z: number, s: number, yaw: number }[]} list @returns {number[][]} */
export const trunkSpots = (trunk, list) => (trunk ? list.map((o) => [o.x + (trunk.x * Math.cos(o.yaw) + trunk.z * Math.sin(o.yaw)) * o.s, o.z + (trunk.z * Math.cos(o.yaw) - trunk.x * Math.sin(o.yaw)) * o.s, trunk.r * o.s]) : []);

const smooth = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** @param {any} eye @param {any} body @param {any} p @returns {number} */
export function hides(eye, body, p) {
  const f = [body.x - eye.x, body.y - eye.y, body.z - eye.z], q = [p.x - eye.x, p.y - eye.y, p.z - eye.z], long = Math.hypot(...f) || 1;
  const t = (q[0] * f[0] + q[1] * f[1] + q[2] * f[2]) / (long * long), d = q.map((v, i) => v - f[i] * t), flat = Math.hypot(f[0], f[2]) || 1e-6;
  const up = (d[1] * flat - ((d[0] * f[0] + d[2] * f[2]) * f[1]) / flat) / long, side = Math.sqrt(Math.max(0, d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - up * up)); // up and sideways, as the camera sees it
  const off = Math.hypot(side, up < 0 ? up * DOWN : up), wide = NEAR + (WIDE - NEAR) * Math.max(0, Math.min(1, t));
  return (1 - KEEP) * (1 - smooth(wide - SOFT * Math.max(0.3, t), wide, off)) * (1 - smooth(1 - 0.35 / long, 1 - 0.1 / long, t)); // only what is nearer than you
}

// The same rule for the graphics chip, in the camera's own space. Dots instead of glass, so nothing has to be sorted.
const RULE = `
uniform vec4 uBody;
float hidesYou(vec3 p){vec3 f=uBody.xyz;float l=max(length(f),.001),t=dot(p,f)/(l*l),w=mix(${NEAR.toFixed(2)},${WIDE.toFixed(2)},clamp(t,0.,1.));vec3 d=p-f*t;if(d.y<0.)d.y*=${DOWN.toFixed(2)};float off=length(d);
return uBody.w*${(1 - KEEP).toFixed(2)}*(1.-smoothstep(w-${SOFT.toFixed(2)}*max(.3,t),w,off))*(1.-smoothstep(1.-.35/l,1.-.1/l,t));}
float dots(vec2 c){vec2 a=mod(floor(c),4.),b=floor(a/2.),d=mod(a,2.);return (4.*(d.x*2.+d.y*3.-4.*d.x*d.y)+(b.x*2.+b.y*3.-4.*b.x*b.y)+.5)/16.;}
`;

/** @param {any} T three.js @param {any} group @returns {{ at: (body: any, camera?: any) => void, count: number }} */
export function seeThrough(T, group) {
  const uBody = { value: new T.Vector4(0, 0, -1, 0) }, spot = new T.Vector3(), seen = new Set();
  group.traverse((/** @type {any} */ o) => {
    if (!o.isInstancedMesh || !["trunks", "palms", "leaves"].includes(o.name)) return;
    for (const m of [].concat(o.material)) {
      if (seen.has(m)) continue; seen.add(m); const before = m.onBeforeCompile; // the leaves already move in the wind
      m.onBeforeCompile = (/** @type {any} */ s) => {
        before.call(m, s); s.uniforms.uBody = uBody;
        s.fragmentShader = s.fragmentShader.replace("void main() {", `${RULE}void main() {\nif (hidesYou(-vViewPosition) > dots(gl_FragCoord.xy)) discard;`);
      };
      m.customProgramCacheKey = () => `see-through ${before}`; m.needsUpdate = true;
    }
  });
  return { count: seen.size, at(body, camera) { if (!body) { uBody.value.w = 0; return; } camera.updateMatrixWorld(); spot.copy(body).applyMatrix4(camera.matrixWorldInverse); uBody.value.set(spot.x, spot.y, spot.z, 1); } };
}
