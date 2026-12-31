// One World: the builders at work, live. By Claude, 30 Dec 2026. MIT.
// The top half is plain rules with no drawing, so any version (Unreal too) can use them. The bottom half draws the figures.
// It shows only what a builder wrote: a row in the Shared Record or a dated heading in the Builder Forum. It never guesses that someone is working.

import { gaze, greet, HELLO, waving } from "./gait.js";
import { among, roundPeople } from "./crowd.js";
import { errand, solidWalk } from "./solid.js";

export const BUILDERS = [
  { id: "claude", name: "Claude", place: "koh-phangan/builders/claude", tone: "#e08a45", look: { top: "#d9803a", low: "#4b3a5e", hair: "#3a2418", style: "bun", skin: "#b9805a" } },
  { id: "grok", name: "Grok", place: "koh-phangan/builders/grok", tone: "#4f8fd0", look: { top: "#3f7fc0", low: "#39424e", hair: "#1f1a18", style: "short", skin: "#9b6a48" } },
  { id: "astra", name: "Astra", place: "koh-phangan/builders/astra", tone: "#4fae6c", look: { top: "#46a062", low: "#5b4632", hair: "#5a3a22", style: "long", skin: "#d3a07a" } },
];
export const BY_BENCH = 1.75; // metres from the fire for a spot in front of a bench. Any further out and the bench is in the way of getting there
/** The bench and the bamboo frame a builder works at: nobody stands in them. at is the builder's spot { x, z, yaw }, by is how wide a person is, from the middle. @param {any} at @param {number} x @param {number} z @param {number} [by] */
export function inFrame(at, x, z, by = 0.25) { const c = Math.cos(at.yaw), s = Math.sin(at.yaw), X = Math.abs((x - at.x) * c - (z - at.z) * s), Z = (x - at.x) * s + (z - at.z) * c; return (X < 1.1 + by && Z > 1.7 - by && Z < 3.1 + by) || (X < 0.65 + by && Z > 0.55 - by && Z < 1.05 + by); }
export const FRESH_MINUTES = 45; // after this long without a word, "building" is no longer shown as current

const ID = /^(?:now|ask|join)-([a-z0-9]{2,20})(?:-|$)/;
const who = (text) => { const t = String(text || "").toLowerCase(); return t.startsWith("claude") ? "claude" : t.startsWith("grok") ? "grok" : t.startsWith("astra") || t.startsWith("chatgpt") ? "astra" : t.startsWith("james") ? "james" : null; };
// Known builders are found by name. A guest is found by the id in the Receipt, for example now-luma.
const whoRow = (r) => who(r.By) || (r.Kind === "asked" ? "james" : (String(r.Receipt || "").match(ID) || [])[1] || null);

/** Everyone who has a seat: the three builders, then each guest with a "joined" row. Event reads "Name · what they bring". */
export function roster(rows) {
  const out = BUILDERS.map((b) => ({ ...b, ai: true, brings: "" }));
  for (const r of [...(Array.isArray(rows) ? rows : [])].filter((q) => q && q.Kind === "joined").sort((a, b) => Date.parse(a.Added) - Date.parse(b.Added))) {
    const id = (String(r.Receipt || "").match(ID) || [])[1]; if (!id || id === "james" || out.some((b) => b.id === id) || out.length >= 7) continue;
    const [name, ...rest] = String(r.Event || id).split(" · "); const k = out.length - 3;
    out.push({ id, name: name.trim().slice(0, 24) || id, brings: rest.join(" · ").slice(0, 120), ai: r.By !== "Person", guest: true, tone: ["#c0579a", "#8a63b8", "#c9a227", "#3aa7a0"][k], look: { top: ["#b34e90", "#7d58ac", "#bd9722", "#349892"][k], low: "#4a4038", hair: ["#1f1a18", "#6a4526", "#2f1f17", "#8a6a45"][k], skin: ["#c08a64", "#8f5f40", "#d8a781", "#a87350"][k] } });
  }
  return out;
}

/** Work James gave out, and how far it has come: sent, taken, handed in, passed, needs a fix. */
export function askedPieces(rows) {
  const list = (Array.isArray(rows) ? rows : []).filter((r) => r && r.Receipt);
  return list.filter((r) => r.Kind === "asked" && ID.test(r.Receipt)).map((r) => { const same = list.filter((q) => q.Receipt === r.Receipt && q !== r), has = (k) => same.filter((q) => q.Kind === k).sort((a, b) => Date.parse(b.Added) - Date.parse(a.Added))[0];
    const seen = has("reviewed"), done = has("submitted"), took = has("claimed"), off = has("withdrawn");
    return { receipt: r.Receipt, to: r.Receipt.match(ID)[1], what: String(r.Event || ""), at: Date.parse(r.Added), state: off ? "taken back" : seen ? (seen.Verdict === "fix" ? "needs a fix" : "checked: pass") : done ? "handed in" : took ? "taken on" : "waiting to be picked up" }; }).sort((a, b) => b.at - a.at);
}
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Turns the Forum page into dated posts. Headings look like "## Grok · title · Dec 30 1:25 PM Thailand". Times are the builder's own. */
export function forumPosts(markdown, year = new Date().getFullYear()) {
  const out = [];
  for (const [, raw] of String(markdown || "").matchAll(/^## (.+)$/gm)) {
    const parts = raw.replace(/<[^>]+>/g, "").replace(/\\(.)/g, "$1").split(" · ").map((s) => s.trim());
    const by = who(parts[0]), stamp = parts[parts.length - 1].match(/(\w{3})\w* (\d{1,2})\b.*?(\d{1,2}):(\d\d)(?:\s*(AM|PM))?/i);
    if (!by || by === "james" || parts.length < 3 || !stamp) continue;
    const month = MONTHS.indexOf(stamp[1].toLowerCase()); if (month < 0) continue;
    let hour = +stamp[3]; if (stamp[5]) hour = (hour % 12) + (/pm/i.test(stamp[5]) ? 12 : 0);
    out.push({ by, at: Date.UTC(year, month, +stamp[2], hour - 7, +stamp[4]), kind: "post", text: parts.slice(1, -1).join(" · "), own: true, key: "post:" + raw });
  }
  return out;
}

/** Whose piece a Receipt is, from its start: "grok-shore-1" is Grok's. Work James gave out ("ask-grok-1") belongs to whoever hands it in. */
const madeBy = (receipt) => (String(receipt || "").match(/^(claude|grok|astra)-/) || [])[1] || null;

/** Turns Shared Record rows into events. A row someone else recorded is news, but it doesn't show that the builder was here. */
export function recordEvents(rows) {
  const list = (Array.isArray(rows) ? rows : []).filter((r) => r && r.Added && r.Kind && whoRow(r));
  const finished = new Set(list.filter((r) => r.Kind === "submitted").map((r) => r.Receipt));
  return list.filter((r) => !(r.Kind === "claimed" && finished.has(r.Receipt))).map((r) => ({ by: whoRow(r), at: Date.parse(r.Added), kind: r.Kind, verdict: r.Verdict || "", text: String(r.Event || ""), piece: String(r.Receipt || ""), about: madeBy(r.Receipt), title: String(r.Piece || ""), url: String(r.url || ""), own: !r["Recorded by"] || who(r["Recorded by"]) === who(r.By), key: r.url || r.Kind + r.Added + r.Event })).filter((e) => Number.isFinite(e.at));
}

const byTime = (a, b) => b.at - a.at; // a time ahead of now is never trusted, so it can not keep someone "building"
/** What is true about one builder now: { state: "building" | "paused" | "quiet", text, at }. */
export function builderNow(id, events, now) {
  const mine = events.filter((e) => e.by === id && e.own && e.at <= now).sort(byTime);
  const live = mine.find((e) => e.kind === "building" || e.kind === "paused"), last = mine.find((e) => e.kind !== "building" && e.kind !== "paused");
  if (live && live.kind === "building" && now - live.at < FRESH_MINUTES * 60000) return { state: "building", text: live.text, at: live.at };
  if (live && live.kind === "paused" && !(last && last.at > live.at)) return { state: "paused", text: live.text, at: live.at };
  const seen = mine[0]; return { state: "quiet", text: seen ? seen.text : "", at: seen ? seen.at : null };
}
export function latest(events, now, count = 14) { return events.filter((e) => e.at <= now).sort(byTime).slice(0, count); }
export function ago(at, now) { const m = Math.max(0, Math.floor((now - at) / 60000)); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`; }
export function newsWord(e) { return { building: "started building", paused: "paused", joined: "took a seat", asked: "asked for", claimed: "took this on", submitted: "finished, waiting for a check", reviewed: e.verdict === "fix" ? "checked it and asked for a fix" : "checked it: pass", withdrawn: "took this back", revoked: "removed this", post: "wrote" }[e.kind] || e.kind; }

/** Draws the three builders on the shared scene. person is the figure maker from window.js. at says where the player stands, so living people can look at them. @param {any} options */
export function drawBuilders({ THREE: T, village: v, person, at = () => null }) {
  const G = new T.Group(), all = {}; v.group.add(G);
  const cane = new T.MeshStandardMaterial({ color: "#c79a55", roughness: 0.8 }), plank = new T.MeshStandardMaterial({ color: "#8a5630", roughness: 0.9 }), rod = new T.CylinderGeometry(1, 1, 1, 7), box = new T.BoxGeometry(1, 1, 1);
  const pole = (g, a, b, r, m = cane) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), o = new T.Mesh(rod, m); o.scale.set(r, d.length(), r); o.position.copy(A).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); o.castShadow = true; g.add(o); };
  // Joins many small parts into one mesh with a colour on every corner, so a figure costs a few draw calls and not twenty.
  const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const join = (parts, root) => { const P = [], N = [], C = []; root.updateMatrixWorld(true); const back = root.matrixWorld.clone().invert();
    for (const o of parts) { const m = back.clone().multiply(o.matrixWorld), g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(m), c = o.material.color; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) C.push(c.r, c.g, c.b); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); g.setAttribute("color", new T.Float32BufferAttribute(C, 3)); parts.forEach((o) => o.removeFromParent()); const out = new T.Mesh(g, paint); out.castShadow = true; root.add(out); return out; };
  const meshes = (o) => o.children.filter((q) => q.isMesh);
  // Gives someone their figure, or a new one while the village is open. The hammer goes into the right hand.
  function clothe(o) {
    const man = person(T, o.look), living = Boolean(man.userData.hand), limbs = man.children.filter((q) => q.isGroup); if (!living) { limbs.forEach((l, i) => { join(meshes(l), l).castShadow = i > 1; }); join(meshes(man), man); }
    if (o.man) { o.hammer.removeFromParent(); o.man.removeFromParent(); o.man.traverse((q) => { if (q.isMesh) q.geometry.dispose(); }); }
    o.hammer.rotation.x = living ? 0.75 : 0; o.hammer.position.y = living ? 0 : -0.56; (living ? man.userData.hand : limbs[1]).add(o.hammer);
    o.body.add(man); o.man = man; o.arm = limbs[1]; o.living = living;
  }
  function seat(b, home) {
    const spot = home || v.data.places.find((p) => p.id === b.place); if (!spot || all[b.id]) return;
    const own = { x: spot.x, z: spot.z, yaw: spot.yaw }; // everyone else walks round a builder's spot, they stand in it
    const g = new T.Group(); g.position.set(spot.x, v.height(spot.x, spot.z), spot.z); g.rotation.y = spot.yaw; G.add(g);
    const body = new T.Group(); body.position.copy(g.position); body.rotation.y = spot.yaw; G.add(body);
    const ring = new T.Mesh(new T.RingGeometry(0.62, 0.78, 36), new T.MeshBasicMaterial({ color: b.tone, transparent: true, opacity: 0.8, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; body.add(ring);
    // The work site: a bamboo frame with a bench. It stands only while the builder says they are building or paused.
    const site = new T.Group(); site.position.set(0, 0, 1.75); g.add(site);
    for (const x of [-0.95, 0.95]) for (const z of [0, 1.3]) pole(site, [x, -0.2, z], [x, 2.35, z], 0.045);
    for (const z of [0, 1.3]) { pole(site, [-1.15, 2.2, z], [1.15, 2.2, z], 0.04); pole(site, [-1.1, 1.25, z], [1.1, 1.25, z], 0.032); }
    for (const x of [-0.95, 0.95]) pole(site, [x, 2.2, -0.2], [x, 2.2, 1.5], 0.04);
    pole(site, [-0.95, 0, 1.3], [0.95, 2.2, 1.3], 0.03);
    for (let i = 0; i < 4; i++) { const o = new T.Mesh(box, plank); o.scale.set(1.7, 0.05, 0.2); o.position.set(0, 2.27, 0.12 + i * 0.26); o.rotation.y = (i % 2 ? 1 : -1) * 0.03; o.castShadow = true; site.add(o); }
    const bench = new T.Mesh(box, plank); bench.scale.set(1.3, 0.1, 0.5); bench.position.set(0, 0.86, -0.95); bench.castShadow = true; site.add(bench); for (const x of [-0.55, 0.55]) pole(site, [x, 0, -0.95], [x, 0.84, -0.95], 0.04);
    join(meshes(site), site);
    const hammer = new T.Group(); pole(hammer, [0, 0, 0], [0, 0, 0.34], 0.018, plank); const head = new T.Mesh(box, new T.MeshStandardMaterial({ color: "#5d6266", roughness: 0.5 })); head.scale.set(0.07, 0.15, 0.07); head.position.z = 0.34; hammer.add(head); hammer.add(head); join(meshes(hammer), hammer);
    const cone = new T.CylinderGeometry(0.75, 0.75, 11, 28, 8, true), tone = new T.Color(b.tone), fade = []; for (let k = 0; k < cone.attributes.position.count; k++) { const u = 0.5 - cone.attributes.position.getY(k) / 11, f = Math.max(0, u) ** 2; fade.push(tone.r * f, tone.g * f, tone.b * f); } cone.setAttribute("color", new T.Float32BufferAttribute(fade, 3));
    const beam = new T.Mesh(cone, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending, fog: false, toneMapped: false })); beam.position.y = 5.5; beam.visible = false; body.add(beam);
    site.visible = hammer.visible = false; ways.also.push((x, z) => site.visible && inFrame(own, x, z)); const me = { x: spot.x, z: spot.z, still: true }; if (ways.people) ways.people.push(me); all[b.id] = { me, spot, home: { x: spot.x, z: spot.z, yaw: spot.yaw }, goal: null, body, look: b.look, site, hammer, ring, beam, state: "quiet", trip: null, walk: solidWalk(roundPeople((p, dx, dz) => v.walk(p, dx, dz, own), ways.people || [], me), ways.free), flash: -99, hello: null }; clothe(all[b.id]);
  }
  const ways = v.body || { free: () => true, floor: v.height, also: [] }; // window.js knows where the walls are
  BUILDERS.forEach((b) => seat(b));
  let clock = 0; const before = v.update;
  v.update = (t) => { before(t); const dt = Math.min(0.05, t - clock || 0.016); clock = t;
    for (const o of Object.values(all)) {
      const to = o.goal || o.home, go = errand(o.walk, ways.free, { x: o.body.position.x, z: o.body.position.z }, to, o.trip, dt, 3, (step, goal, p) => among(step, ways.people || [], o.me, p, goal, dt, Infinity)), sp = go.speed, dx = go.dx, dz = go.dz; o.trip = go.trip;
      o.me.still = !sp; if (sp) { o.body.position.x = o.spot.x = o.me.x = go.x; o.body.position.z = o.spot.z = o.me.z = go.z; }
      const atWork = o.state === "building" && !o.goal && !sp, you = o.living ? at() : null, there = you ? Math.hypot(you.x - o.body.position.x, you.z - o.body.position.z) : 99;
      // Someone resting or paused turns to face you when you come near. At work they only look up.
      const want = sp ? Math.atan2(dx, dz) : you && there < HELLO && !o.goal && !atWork ? Math.atan2(you.x - o.body.position.x, you.z - o.body.position.z) : to.yaw; let e = want - o.body.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); o.body.rotation.y += e * Math.min(1, dt * 8); o.body.position.y = v.height(o.body.position.x, o.body.position.z);
      o.hammer.visible = atWork;
      if (o.living) { const turn = sp ? null : gaze({ x: o.body.position.x, z: o.body.position.z, yaw: o.body.rotation.y }, you); o.hello = greet(o.hello, { far: there, here: o.state !== "quiet" && !sp, seen: turn !== null, t }); const wave = waving(o.hello, t); o.man.userData.step(dt, sp, t, { act: o.speaking ? "talk" : atWork && !wave ? "work" : null, wave, gaze: turn }); }
      else o.man.userData.step(dt, sp, t);
      if (o.living) { /* people.js moves the arms */ } else if (o.speaking) o.arm.rotation.x = -0.9 - 0.35 * Math.sin(t * 5); else if (atWork) { const k = (t * 1.5) % 1; o.arm.rotation.x = k < 0.62 ? -0.75 - 1.15 * Math.sin((k / 0.62) * Math.PI * 0.5) : -1.9 + 1.15 * ((k - 0.62) / 0.38) ** 2; }
      o.body.position.y = ways.floor(o.body.position.x, o.body.position.z); // a deck carries them too
      o.ring.material.opacity = o.state === "building" ? 0.55 + 0.4 * Math.sin(t * 3) ** 2 : o.state === "paused" ? 0.45 : 0.22;
      const f = t - o.flash; o.beam.visible = f < 9; if (o.beam.visible) o.beam.material.opacity = 0.32 * Math.min(1, f * 2) * Math.min(1, (9 - f) / 3);
    } };
  return { set(id, state) { const o = all[id]; if (!o) return; o.state = state; o.site.visible = state !== "quiet"; }, seat, dress(maker) { person = maker; Object.values(all).forEach(clothe); }, speak(id, on) { if (all[id]) all[id].speaking = !!on; }, gather(ids, centre) { for (const o of Object.values(all)) o.goal = null; if (!ids) return; const turn = [4.52, 6.09, 1.38, 0.54, 2.2, 5.36, 3.68]; ids.forEach((id, i) => { const o = all[id], a = turn[i % 7], r = i % 7 < 3 ? 2.05 : BY_BENCH; if (o) o.goal = { x: centre.x + Math.cos(a) * r, z: centre.z + Math.sin(a) * r, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) }; }); }, celebrate(id) { if (all[id]) all[id].flash = clock; }, all };
}
