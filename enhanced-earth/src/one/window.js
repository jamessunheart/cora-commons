// One World: a window you can walk through, on top of village.js. By Claude, 30 Dec 2026. MIT.
//   const w = await openVillage({ THREE, GLTFLoader, host: element, base: "/one/", onNear: (place) => {}, onLabels: (list) => {} });
//   w.move(x, y)   thumb-stick or keys, -1..1 (y = ahead)     w.turn(dx, dy)  drag to look around
//   onLabels also gets rect: rect(placeId) is where a piece stands on screen (0..1), or null when you can't see its front. Keep names off the sign with it.
//   w.goTo(placeId)  walk there, round anything in the way   w.going()  the place you are walking to, or null   w.stop()  stand still now   w.seatNear()  a place to sit in reach   w.sit()  walk there and sit   w.stand()   w.seat()  where you sit, or null   w.shot("map" | "arrival" | "arrival_phone" | null)  the agreed camera spots   w.stats()   w.close()
import { buildVillage } from "./village.js";
import { stillShadows } from "./shadows.js";
import { stepTo } from "./names.js";
import { reached, seatNear, seatsOf, sitPose, SIT_DROP } from "./sit.js";

/** @param {any} T @param {any} look @returns {any} */
export function person(T, look = {}) {
  const g = new T.Group(); g.userData.moves = 1.4; const M = (c) => new T.MeshStandardMaterial({ color: c, roughness: 0.85 }), skin = M(look.skin || "#b9805a"), hair = M(look.hair || "#2f1f17"), top = M(look.top || "#5f86a8"), low = M(look.low || "#5a3450");
  const add = (p, geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; }, cap = (r, l) => new T.CapsuleGeometry(r, l, 4, 10);
  add(g, new T.SphereGeometry(0.155, 16, 12), skin, 0, 1.56, 0).scale.set(0.95, 1.12, 1); const h = add(g, new T.SphereGeometry(0.172, 16, 12, 0, 6.29, 0, 1.75), hair, 0, 1.6, -0.02); h.scale.set(1, 1.08, 1.06); h.rotation.x = -0.32;
  add(g, new T.CylinderGeometry(0.05, 0.06, 0.12, 8), skin, 0, 1.38, 0);
  const t = add(g, new T.LatheGeometry([[0.001, 0.98], [0.15, 0.98], [0.155, 1.08], [0.185, 1.24], [0.17, 1.33], [0.07, 1.375], [0.001, 1.38]].map(([x, y]) => new T.Vector2(x, y)), 14), top, 0, 0, 0); t.scale.z = 0.68;
  const hip = add(g, new T.LatheGeometry([[0.001, 0.72], [0.17, 0.72], [0.175, 0.9], [0.15, 1.0], [0.001, 1.0]].map(([x, y]) => new T.Vector2(x, y)), 14), low, 0, 0, 0); hip.scale.z = 0.76;
  const limb = (x, y, z, parts) => { const p = new T.Group(); p.position.set(x, y, z); parts.forEach(([r, l, m, dy]) => add(p, cap(r, l), m, 0, dy, 0)); g.add(p); return p; };
  const L = { la: limb(-0.215, 1.29, 0, [[0.052, 0.2, top, -0.12], [0.041, 0.3, skin, -0.38]]), ra: limb(0.215, 1.29, 0, [[0.052, 0.2, top, -0.12], [0.041, 0.3, skin, -0.38]]), ll: limb(-0.088, 0.82, 0, [[0.082, 0.36, low, -0.2], [0.05, 0.3, skin, -0.56]]), rl: limb(0.088, 0.82, 0, [[0.082, 0.36, low, -0.2], [0.05, 0.3, skin, -0.56]]) };
  for (const k of ["ll", "rl"]) add(L[k], new T.BoxGeometry(0.1, 0.06, 0.24), hair, 0, -0.785, 0.045);
  L.la.rotation.z = -0.1; L.ra.rotation.z = 0.1; let ph = 0, amp = 0;
  g.userData.step = (dt, speed, t = 0) => { amp += ((speed > 0.1 ? Math.min(1, speed / 3) : 0) - amp) * Math.min(1, dt * 9); ph += dt * speed * 2.5; const s = Math.sin(ph) * 0.72 * amp; L.ll.rotation.x = s; L.rl.rotation.x = -s; L.la.rotation.x = -s * 0.8; L.ra.rotation.x = s * 0.8; g.children[0].parent.position.y += 0; t && (g.scale.y = 1 + Math.sin(t * 1.7) * 0.004); };
  return g;
}

/** @param {any} options @returns {Promise<any>} */
export async function openVillage({ THREE: T, GLTFLoader, host, base = "./", record = null, look, onNear, onLabels, onReady, data, privateAssets = "", debug = false, still = true }) {
  const phone = Math.min(host.clientWidth, host.clientHeight) < 620, R = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  let pr = Math.min(devicePixelRatio || 1, phone ? 1.6 : 2), light = false; R.setPixelRatio(pr); host.appendChild(R.domElement); Object.assign(R.domElement.style, { display: "block", width: "100%", height: "100%", touchAction: "none" });
  const v = await buildVillage({ THREE: T, GLTFLoader, renderer: R, base, phone, record, data, privateAssets, debug }), S = v.data, scene = new T.Scene(); scene.add(v.group); scene.fog = v.fog; scene.background = v.sky;
  const cam = new T.PerspectiveCamera(55, 1, 0.1, 900), me = person(T, look); scene.add(me);
  let p = { x: S.player.start[0], z: S.player.start[1] }, yaw = Math.atan2(S.player.facing[0], S.player.facing[1]), az = yaw + Math.PI, el = 0.2, dist = phone ? 6.4 : 6, inp = [0, 0], goal = null, near = null, shot = null, on = true, last = 0, start = performance.now(), fn = 0, ft = 0, fps = 0, focus = new T.Vector3(p.x, 0, p.z);
  const seats = seatsOf(S.places); let seat = null, lastSeat = null, down = 0, settle = false; // p stays in front of the seat while you sit, so getting up is only walking on
  const size = () => { const w = host.clientWidth || 1, h = host.clientHeight || 1; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; size(); const ro = new ResizeObserver(size); ro.observe(host);
  const shadow = new T.Mesh(new T.CircleGeometry(0.42, 20), new T.MeshBasicMaterial({ color: "#3a2a18", transparent: true, opacity: 0.22, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
  const info = Object.entries(S.info).map(([id, [name, says]]) => { const q = S.places.find((o) => o.id === id); return { id, name, says, get x() { return q.x; }, get z() { return q.z; }, r: (q.solid || 1.5) + 2.6, top: { "world-tree": 5.4, lodge: 9.6, "shared-table": 6.4, gate: 5, stall: 3.4 }[q.asset] || 1.8 }; });
  const tmp = new T.Vector3(), shade = still ? stillShadows({ THREE: T, renderer: R, scene, sun: v.sun, camera: cam }) : null; // still: false draws every shadow again each frame, as before
  const rect = (id) => { const m = v.named[id]; if (!m) return null; const b = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox); if (m.worldToLocal(tmp.copy(cam.position)).z < b.max.z) return null; let l = 1, r = 0, t = 1, u = 0; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) { m.localToWorld(tmp.set(x, y, b.max.z)).project(cam); if (tmp.z > 1) return null; const X = (tmp.x + 1) / 2, Y = (1 - tmp.y) / 2; l = Math.min(l, X); r = Math.max(r, X); t = Math.min(t, Y); u = Math.max(u, Y); } return r > l && u > t ? { left: l, right: r, top: t, bottom: u } : null; };
  function frame(now) {
    if (!on) return; requestAnimationFrame(frame); const t = (now - start) / 1000, dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    let mx = inp[0], my = inp[1], sp = 0; const m = Math.min(1, Math.hypot(mx, my));
    if (m > 0.1) { goal = null; seat = null; const s = Math.sin(az), c = Math.cos(az), dx = (-s * my + c * mx) / Math.hypot(mx, my), dz = (-c * my - s * mx) / Math.hypot(mx, my), k = S.player.speed * m * dt, q = v.walk(p, dx * k, dz * k); sp = q === p ? 0 : S.player.speed * m; p = { x: q.x, z: q.z }; yaw = Math.atan2(dx, dz); az -= mx * dt * 0.7; }
    else if (goal) { const q = stepTo(v.walk, p, goal, S.player.speed * dt); if (!q) { if (goal.seat && reached(goal.seat, p)) { seat = lastSeat = goal.seat; yaw = seat.yaw; settle = true; } goal = null; } else { sp = S.player.speed; yaw = Math.atan2(q.x - p.x, q.z - p.z); let e = Math.atan2(goal.x - q.x, goal.z - q.z) + Math.PI - az; e = Math.atan2(Math.sin(e), Math.cos(e)); az += e * Math.min(1, dt * 1.2); p = q; } }
    down = Math.max(0, Math.min(1, down + (seat ? dt : -dt) * 2.2)); const sat = down * down * (3 - 2 * down), at = sat ? { x: p.x + (lastSeat.x - p.x) * sat, z: p.z + (lastSeat.z - p.z) * sat } : p;
    if (settle) { let a = yaw + Math.PI + (phone ? 0.2 : 0.5) - az; a = Math.atan2(Math.sin(a), Math.cos(a)); az += a * Math.min(1, dt * 2); if (!seat || Math.abs(a) < 0.02) settle = false; } // look over your own shoulder, until you drag
    const y = Math.max(-0.35, v.height(at.x, at.z)); let e = yaw - me.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); me.rotation.y += e * Math.min(1, dt * 11); me.position.set(at.x, me.position.y + (y - SIT_DROP * sat - me.position.y) * Math.min(1, dt * 12), at.z); me.userData.step(dt, sp, t); if (lastSeat) sitPose(T, me, sat); shadow.position.set(at.x, y + 0.03, at.z);
    if (shot) { const c = S.cameras[shot]; cam.fov = c.fov; cam.position.set(...c.position); cam.lookAt(...c.target); }
    else { focus.lerp(tmp.set(at.x, me.position.y + 1.45, at.z), Math.min(1, dt * 8)); cam.fov = phone ? 62 : 52; const far = dist * (1 - 0.25 * sat), h = Math.cos(el) * far; let X = focus.x + Math.sin(az) * h, Z = focus.z + Math.cos(az) * h; cam.position.set(X, Math.max(focus.y + Math.sin(el) * far, v.height(X, Z) + 0.7, 0.8), Z); cam.lookAt(focus.x - Math.sin(az) * 1.6, focus.y + 0.35, focus.z - Math.cos(az) * 1.6); }
    cam.updateProjectionMatrix(); v.update(t); if (shade) shade.update(t); R.render(scene, cam);
    let n = null, bd = 1e9; for (const o of info) { const d = Math.hypot(o.x - p.x, o.z - p.z) - o.r; if (d < 0 && d < bd) { bd = d; n = o; } } if (n !== near) { near = n; onNear && onNear(n); }
    if (onLabels) onLabels(info.map((o) => { tmp.set(o.x, v.height(o.x, o.z) + o.top, o.z); const d = tmp.distanceTo(cam.position); tmp.project(cam); return { ...o, d, sx: (tmp.x + 1) / 2, sy: (1 - tmp.y) / 2, seen: tmp.z < 1 && Math.abs(tmp.x) < 1 && Math.abs(tmp.y) < 1 }; }), rect);
    fn++; if (now - ft > 2500) { fps = ft ? Math.round((fn * 1000) / (now - ft)) : 0; fn = 0; ft = now; if (fps && fps < 26 && !light) { light = true; pr = 1; R.setPixelRatio(1); if (!shade || !shade.still()) R.shadowMap.autoUpdate = false; size(); } }
  }
  requestAnimationFrame(frame); onReady && onReady(v);
  return { rect, add: (o) => { const i = info.findIndex((q) => q.id === o.id); if (i < 0) info.push(o); }, move: (x, y) => { inp = [x, y]; }, turn: (dx, dy) => { settle = false; az -= dx * 0.006; el = Math.max(-0.05, Math.min(1.1, el + dy * 0.004)); }, zoom: (k) => { dist = Math.max(3, Math.min(16, dist * k)); }, goTo: (id) => { const o = info.find((q) => q.id === id); if (o) { seat = null; goal = { id, x: o.x, z: o.z, r: o.r - 0.6 }; } }, going: () => goal && goal.id, stop: () => { goal = null; inp = [0, 0]; }, seatNear: () => seatNear(seats, p), seat: () => seat, stand: () => { seat = null; }, sit: () => { const s = seat ? null : seatNear(seats, p); if (s) goal = { id: s.id, x: s.front.x, z: s.front.z, r: 0.2, seat: s }; return s; }, jump: (id) => { const o = S.places.find((q) => q.id === id); if (!o) return; goal = null; seat = null; down = 0; const spots = [{ x: o.x, z: o.z + 3.2 }, { x: o.x, z: o.z - 3.2 }, { x: o.x - 3.2, z: o.z }, { x: o.x + 3.2, z: o.z }]; p = spots.find((q) => v.shoreDist(q.x, q.z) >= -0.2 && v.height(q.x, q.z) <= 3) || spots[0]; yaw = Math.atan2(o.x - p.x, o.z - p.z); az = yaw + Math.PI; }, shot: (k) => { shot = k && S.cameras[k] ? k : null; }, stats: () => ({ fps, light, shadows: R.shadowMap.enabled, calls: R.info.render.calls, triangles: R.info.render.triangles, version: S.version, missing: v.missing, standIns: v.standIns }), village: v, at: () => p, close: () => { on = false; ro.disconnect(); if (shade) shade.close(); R.dispose(); R.domElement.remove(); } };
}
