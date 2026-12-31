// One World: a person in one light mesh, with a face, hands, and knees and elbows that bend. By Claude, 31 Dec 2026. MIT.
//   const man = livingPerson(THREE, { top, low, hair, skin, style: "short" | "long" | "bun" });   each frame: man.userData.step(seconds, speed, clock, doing);
// It stands in for person() in window.js: same size, same step(), and sit.js works on it. The movement rules are in gait.js.
// Everything is made here from numbers. Nothing is downloaded.
import { LEG, restPose, stepOn, talkPose, walkPose, wavePose, workPose } from "./gait.js";

export const MOST_TRIANGLES = 800;
const SPINE_Y = 0.95, NECK_Y = 1.41, SHOULDER = [0.2, 1.3], ELBOW = 0.27, HEAD = [0, 1.57, 0.005, 0.122, 0.155, 0.138];
const B = { hips: 0, spine: 1, head: 2, eyes: 3, la: 4, lf: 5, ra: 6, rf: 7, ll: 8, lk: 9, rl: 10, rk: 11 };
let made = 0;

/** @param {any} T @param {any} look */
function body(T, look) {
  const P = [], N = [], C = [], I = [], SI = [], SW = [];
  // One part: points { p, w } with triangles, all one colour. Its own normals keep a sleeve edge crisp and a round arm smooth.
  const part = (color, points, faces) => {
    const g = new T.BufferGeometry(), c = new T.Color(color), at = P.length / 3; g.setAttribute("position", new T.Float32BufferAttribute(points.flatMap((q) => q.p), 3)); g.setIndex(faces); g.computeVertexNormals(); N.push(...g.attributes.normal.array);
    for (const q of points) { P.push(...q.p); C.push(c.r, c.g, c.b); const [a, b = [0, 0]] = q.w; SI.push(a[0], b[0], 0, 0); SW.push(a[1], b[1], 0, 0); }
    for (const i of faces) I.push(at + i);
  };
  // A tube of rings from top to bottom: [y, width, depth, weights, x, z].
  const tube = (color, sides, rings, { top = false, end = false } = {}) => {
    const pts = [], f = [];
    for (const [y, rx, rz, w, x = 0, z = 0] of rings) for (let i = 0; i < sides; i++) { const a = ((i + 0.5) / sides) * Math.PI * 2; pts.push({ p: [x + Math.sin(a) * rx, y, z + Math.cos(a) * rz], w }); }
    for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < sides; i++) { const a = r * sides + i, b = r * sides + (i + 1) % sides; f.push(a, a + sides, b, b, a + sides, b + sides); }
    const last = (rings.length - 1) * sides; for (let i = 1; i + 1 < sides; i++) { if (top) f.push(0, i, i + 1); if (end) f.push(last, last + i + 1, last + i); }
    part(color, pts, f);
  };
  const one = (b) => [[b, 1]], two = (a, b, k = 0.5) => [[a, 1 - k], [b, k]], skin = look.skin || "#b9805a", hair = look.hair || "#2f1f17", top = look.top || "#5f86a8", low = look.low || "#5a3450";
  tube(low, 10, [[1.0, 0.138, 0.1, two(0, 1)], [0.9, 0.166, 0.118, one(0)], [0.8, 0.174, 0.114, one(0)], [0.735, 0.1, 0.085, one(0)]], { end: true });
  tube(top, 10, [[1.385, 0.06, 0.058, one(1)], [1.335, 0.158, 0.092, one(1)], [1.23, 0.178, 0.116, one(1)], [1.07, 0.15, 0.106, one(1)], [0.92, 0.176, 0.13, two(0, 1, 0.35)]]);
  tube(skin, 6, [[1.47, 0.048, 0.05, one(2)], [1.36, 0.055, 0.055, one(1)]]);
  for (const s of [-1, 1]) {
    const arm = s < 0 ? B.la : B.ra, fore = arm + 1, leg = s < 0 ? B.ll : B.rl, shin = leg + 1, x = s * SHOULDER[0], lx = s * 0.088;
    tube(top, 6, [[1.35, 0.035, 0.05, two(1, arm), x * 0.92], [1.29, 0.062, 0.066, one(arm), x], [1.09, 0.06, 0.064, one(arm), x * 1.03]], { top: true });
    tube(skin, 6, [[1.12, 0.043, 0.045, one(arm), x * 1.03], [1.03, 0.039, 0.041, two(arm, fore), x * 1.03], [0.94, 0.038, 0.04, one(fore), x * 1.03], [0.795, 0.026, 0.03, one(fore), x * 1.03], [0.74, 0.027, 0.045, one(fore), x * 1.03, 0.006], [0.665, 0.021, 0.035, one(fore), x * 1.03, 0.008]], { end: true });
    part(skin, [[0, 0.775, 0.03], [0, 0.735, 0.03], [-s * 0.012, 0.715, 0.074], [s * 0.016, 0.75, 0.035]].map((q) => ({ p: [x * 1.03 + q[0], q[1], q[2]], w: one(fore) })), s > 0 ? [0, 2, 1, 0, 3, 2, 1, 2, 3] : [0, 1, 2, 0, 2, 3, 1, 3, 2]);
    tube(low, 7, [[0.86, 0.066, 0.09, two(0, leg), lx * 0.95], [0.66, 0.084, 0.092, one(leg), lx], [0.47, 0.074, 0.08, two(leg, shin, 0.25), lx], [0.37, 0.074, 0.08, two(leg, shin, 0.8), lx], [0.2, 0.086, 0.094, one(shin), lx]]);
    tube(skin, 5, [[0.25, 0.043, 0.047, one(shin), lx], [0.06, 0.034, 0.04, one(shin), lx]]);
    const foot = [[-0.036, 0.075, -0.055], [0.036, 0.075, -0.055], [0.042, 0.045, 0.15], [-0.042, 0.045, 0.15], [-0.042, 0, -0.06], [0.042, 0, -0.06], [0.05, 0, 0.165], [-0.05, 0, 0.165]];
    part(hair, foot.map((q) => ({ p: [lx + q[0], q[1], q[2]], w: one(shin) })), [0, 3, 2, 0, 2, 1, 3, 7, 6, 3, 6, 2, 1, 2, 6, 1, 6, 5, 0, 4, 7, 0, 7, 3, 0, 1, 5, 0, 5, 4]);
  }
  // Head, face and hair.
  const [hx, hy, hz, rx, ry, rz] = HEAD, on = (x, y, out = 0.004) => [x, hy + y, hz + rz * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2 - (y / ry) ** 2)) + out];
  const ball = (color, sides, rows, from, to, [cx, cy, cz, a, b, c], w = one(2)) => { const rings = []; for (let j = 0; j <= rows; j++) { const u = from + ((to - from) * j) / rows; rings.push([cy + Math.cos(u) * b, Math.max(0.001, Math.sin(u) * a), Math.max(0.001, Math.sin(u) * c), w, cx, cz]); } tube(color, sides, rings); };
  ball(skin, 10, 5, 0.55, Math.PI - 0.32, HEAD);
  const crown = [], faces = [], sides = 10, rows = 3; // the hairline is high in front and low behind
  for (let j = 0; j <= rows; j++) for (let i = 0; i < sides; i++) { const a = ((i + 0.5) / sides) * Math.PI * 2, back = (1 - Math.cos(a)) / 2, u = 0.12 + ((1.0 + 1.0 * back ** 0.75 - 0.12) * j) / rows, wide = j === rows ? 1.05 : 1.13; crown.push({ p: [hx + Math.sin(a) * Math.sin(u) * rx * wide, hy + 0.008 + Math.cos(u) * ry * 1.1, hz - 0.006 + Math.cos(a) * Math.sin(u) * rz * wide], w: one(2) }); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + (i + 1) % sides; faces.push(a, a + sides, b, b, a + sides, b + sides); }
  for (let i = 1; i + 1 < sides; i++) faces.push(0, i, i + 1); part(hair, crown, faces);
  if (look.style === "bun") ball(hair, 6, 3, 0.2, Math.PI - 0.2, [0, hy + 0.13, hz - 0.12, 0.055, 0.055, 0.055]);
  if (look.style === "long") tube(hair, 6, [[hy + 0.02, 0.125, 0.06, one(2), 0, -0.095], [hy - 0.12, 0.118, 0.045, one(2), 0, -0.1], [hy - 0.25, 0.07, 0.022, two(2, 1, 0.6), 0, -0.118]]);
  for (const s of [-1, 1]) {
    const eye = []; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; eye.push({ p: on(s * 0.047 + Math.cos(a) * 0.0135, 0.004 + Math.sin(a) * 0.02), w: one(3) }); } part("#1d1512", eye, [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
    part("#fff4e0", [[0.001, 0.007], [0.008, 0.007], [0.008, 0.015], [0.001, 0.015]].map(([x, y]) => ({ p: on(s * 0.047 + x, y, 0.006), w: one(3) })), [0, 1, 2, 0, 2, 3]); // the light in the eye
    const brow = [[0.026, 0.047], [0.07, 0.045], [0.07, 0.053], [0.026, 0.056]].map(([x, y]) => ({ p: on(s * x, y, 0.005), w: one(2) })); part(hair, brow, s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
  }
  const lip = [[-0.036, -0.058], [0, -0.071], [0.036, -0.058], [0, -0.08]].map(([x, y]) => ({ p: on(x, y), w: one(2) })); part("#7a3b30", lip, [0, 3, 1, 1, 3, 2]);
  const tip = on(0, -0.026, 0.022); part(skin, [on(0, 0.012, 0), on(-0.017, -0.034, 0), on(0.017, -0.034, 0), tip].map((p) => ({ p, w: one(2) })), [0, 1, 3, 0, 3, 2, 1, 2, 3]);

  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); g.setAttribute("color", new T.Float32BufferAttribute(C, 3));
  g.setAttribute("skinIndex", new T.Uint16BufferAttribute(SI, 4)); g.setAttribute("skinWeight", new T.Float32BufferAttribute(SW, 4)); g.setIndex(I); return g;
}

/** @param {any} T @param {any} [look] @returns {any} */
export function livingPerson(T, look = {}) {
  const man = new T.Group(), seed = ++made, limb = (parent, x, y, z) => { const o = new T.Group(); o.position.set(x, y, z); parent.add(o); return o; };
  // Arms and legs hang from the person, in the order sit.js expects: left arm, right arm, left leg, right leg.
  const la = limb(man, -SHOULDER[0], SHOULDER[1], 0), ra = limb(man, SHOULDER[0], SHOULDER[1], 0), ll = limb(man, -0.088, LEG.hip, 0), rl = limb(man, 0.088, LEG.hip, 0);
  const lf = limb(la, 0, -ELBOW, 0), rf = limb(ra, 0, -ELBOW, 0), lk = limb(ll, 0, -LEG.thigh, 0), rk = limb(rl, 0, -LEG.thigh, 0);
  const hips = new T.Bone(), spine = new T.Bone(), head = new T.Bone(), eyes = new T.Bone(); man.add(hips); hips.position.y = LEG.hip; hips.add(spine); spine.position.y = SPINE_Y - LEG.hip; spine.add(head); head.position.y = NECK_Y - SPINE_Y; head.add(eyes); eyes.position.y = HEAD[1] + 0.004 - NECK_Y;
  const mesh = new T.SkinnedMesh(body(T, look), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })); mesh.castShadow = true; man.add(mesh); man.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton([hips, spine, head, eyes, la, lf, ra, rf, ll, lk, rl, rk])); mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.95, 0), 1.35);
  const hand = limb(rf, 0, -0.29, 0.02), u = man.userData; u.moves = 1.4; u.knees = [lk, rk]; u.hand = hand; u.triangles = mesh.geometry.index.count / 3;
  let phase = 0, amount = 0, work = 0, wave = 0, talk = 0, look_ = 0, pace = 0; const v = new T.Vector3(), mix = (a, b, k) => a + (b - a) * k;
  /** doing: { act: "work" | "talk" | null, wave: boolean, gaze: radians or null } @param {number} dt @param {number} speed @param {number} [t] @param {any} [doing] */
  u.step = (dt, speed, t = 0, doing = {}) => {
    const ease = (now, to, k) => now + (to - now) * Math.min(1, dt * k), going = speed > 0.1;
    if (going) pace = speed; amount = ease(amount, going ? 1 : 0, 9); if (amount < 0.002) amount = 0; phase = (phase + stepOn(going ? speed : pace * amount, dt)) % (Math.PI * 2);
    work = ease(work, doing.act === "work" ? 1 : 0, 6); talk = ease(talk, doing.act === "talk" ? 1 : 0, 5); wave = ease(wave, doing.wave ? 1 : 0, 6); look_ = ease(look_, doing.gaze ?? 0, 5);
    const w = walkPose(phase, pace, amount), r = restPose(t, seed), k = workPose(t), h = wavePose(t), s = talkPose(t), still = 1 - amount;
    hips.position.y = LEG.hip - w.drop; hips.rotation.z = r.sway * still; ll.position.y = rl.position.y = LEG.hip - w.drop;
    ll.rotation.set(w.left.hip, 0, -0.02); rl.rotation.set(w.right.hip, 0, 0.02); lk.rotation.x = w.left.knee; rk.rotation.x = w.right.knee;
    const turn = look_ * 0.25; spine.rotation.set(w.lean + k.lean * work + 0.012 * r.breath * still, w.twist + turn, -r.sway * 1.5 * still);
    head.rotation.set(-w.lean + r.nod * still + 0.22 * work * (1 - Math.min(1, Math.abs(look_) * 3)), -w.twist + (look_ ? look_ * 0.75 : 0) + r.head * still * (doing.gaze == null ? 1 : 0.15), 0); eyes.scale.y = r.blink ? 0.12 : 1;
    // The shoulders follow the chest, then each arm swings from there.
    hips.updateMatrix(); spine.updateMatrix();
    for (const [arm, side] of [[la, -1], [ra, 1]]) arm.position.copy(v.set(side * SHOULDER[0], SHOULDER[1] - SPINE_Y + 0.004 * r.breath * still, 0).applyMatrix4(spine.matrix).applyMatrix4(hips.matrix));
    const L = { x: mix(w.leftArm.shoulder, s.left.shoulder, talk), z: -0.09, e: mix(w.leftArm.elbow, s.left.elbow, talk), side: 0 }, Rr = { x: mix(w.rightArm.shoulder, s.right.shoulder, talk), e: mix(w.rightArm.elbow, s.right.elbow, talk) };
    la.rotation.set(mix(L.x, h.shoulder, wave), 0, mix(L.z, h.out, wave)); lf.rotation.set(mix(L.e, h.elbow, wave), 0, h.side * wave);
    ra.rotation.set(mix(Rr.x, k.shoulder, work), 0, 0.09); rf.rotation.set(mix(Rr.e, k.elbow, work), 0, 0);
  };
  u.step(0, 0, 0); return man;
}
