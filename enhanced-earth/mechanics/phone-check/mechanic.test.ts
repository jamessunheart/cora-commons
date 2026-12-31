import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { deviceKind, lines, newCheck, ROUND, speedOf, verdict, whyText } from "../../src/one/phoneCheck.js";
import { mechanic, phoneCheckOn } from "./index.ts";

type Place = { id: string; x: number; z: number; solid?: number };
const scene = JSON.parse(readFileSync("public/one/village.scene.json", "utf8")) as { places: Place[]; player: { start: [number, number]; speed: number } };

/** Walks the round in a straight line, one picture every ms milliseconds. each() may stop, steer or carry the player. */
function walk(ms: number, each: (c: ReturnType<typeof newCheck>, w: { t: number; at: { x: number; z: number }; going: string | null }) => void = () => {}) {
  const c = newCheck(scene.places), w = { t: 0, at: { x: scene.player.start[0], z: scene.player.start[1] }, going: null as string | null };
  const went: string[] = [];
  for (let i = 0; i < 100000 && c.state().phase !== "done"; i += 1) {
    const go = c.frame(w.t, w.at, w.going);
    if (go) { went.push(go); w.going = go; }
    each(c, w);
    const to = scene.places.find((p) => p.id === w.going);
    if (to) {
      const d = Math.hypot(to.x - w.at.x, to.z - w.at.z), k = scene.player.speed * Math.min(0.05, ms / 1000);
      if (d < (to.solid || 1.5) + 2) w.going = null; else w.at = { x: w.at.x + ((to.x - w.at.x) / d) * k, z: w.at.z + ((to.z - w.at.z) / d) * k };
    }
    w.t += ms;
  }
  return { went, c, r: c.end() };
}
type Check = ReturnType<typeof newCheck>;
type World = { t: number; at: { x: number; z: number }; going: string | null };
const stopTap = (c: Check, w: World) => { if (c.state().phase === "walk" && c.state().asking) { c.halt("button"); w.going = null; } };
/** You hold Ahead for a second, then let go. */
const holdAndLift = (c: Check, w: World) => { if (c.state().phase !== "lift") return; if (!c.state().holding) c.press(); w.at = { x: w.at.x, z: w.at.z - 0.05 }; if (c.state().enough) c.lift(); };
/** You go to the home screen for ten seconds while walking. The village stops you, and no pictures are drawn. */
const leaveAndReturn = (c: Check, w: World) => { if (c.state().phase === "leave" && c.state().asking) { c.halt("left"); c.hide(); w.going = null; w.t += 10000; c.back(); } };
const tapWhenAsked = (c: Check, w: World) => { stopTap(c, w); holdAndLift(c, w); leaveAndReturn(c, w); };
const about = { moved: false, where: "in a test" };

test("the phone check starts off", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(phoneCheckOn({}), false);
  assert.equal(phoneCheckOn({ "phone-check": true }), true);
});

test("every stop on the round is in the shared scene", () => {
  for (const id of ROUND) assert.equal(scene.places.some((p) => p.id === id), true, id);
});

test("a full round: four walks, three stops, and a good result on a phone", () => {
  const { went, r } = walk(16, tapWhenAsked);
  assert.deepEqual(went.slice(0, 4), ROUND);
  assert.equal(went.length, 5); // one more walk, to leave the page from
  assert.deepEqual([r.stop, r.lift, r.leave], ["stood still", "stood still", "stood still"]);
  assert.equal(r.why, "");
  assert.equal(r.fps >= 60 && r.enough, true);
  assert.deepEqual({ ...verdict(r, "phone", false) }, { state: "good", speed: "Smooth", head: "It runs well on this phone", counts: true });
});

test("if you keep moving after Stop walking, it is never called good", () => {
  const { r } = walk(16, (c) => { if (c.state().phase === "walk" && c.state().asking) c.halt("button"); }); // the walk goes on
  assert.equal(r.stop, "kept moving");
  assert.equal(r.drift > 1, true);
  assert.equal(verdict(r, "phone", false).state, "fix");
});

test("your own word counts: unwanted movement needs a fix, and no answer is not a yes", () => {
  const { r } = walk(16, tapWhenAsked);
  assert.equal(verdict(r, "phone", true).state, "fix");
  assert.equal(verdict(r, "phone", null).state, "part");
  assert.equal(verdict(r, "phone", null).counts, false);
});

test("a slow phone is told so, and one long freeze is not smooth", () => {
  assert.equal(verdict(walk(100, tapWhenAsked).r, "phone", false).state, "slow");
  let froze = false;
  const { r } = walk(16, (c, w) => { if (!froze && w.t > 3000) { froze = true; w.t += 900; } tapWhenAsked(c, w); });
  assert.equal(r.longest >= 900, true);
  assert.equal(verdict(r, "phone", false).speed, "Good enough");
});

test("leaving, steering, stopping early and never tapping are each told apart, and none is a full check", () => {
  const ends: [string, Parameters<typeof walk>[1]][] = [
    ["left", (c, w) => { if (w.t > 2000) c.halt("left"); }],
    ["steered", (_c, w) => { if (w.t > 2000) w.going = null; }],
    ["stopped early", (c, w) => { if (w.t > 2000 && w.going) { c.halt("button"); w.going = null; } }],
    ["no stop", () => {}],
  ];
  for (const [why, each] of ends) {
    const { r } = walk(16, each);
    assert.equal(r.why, why);
    assert.notEqual(whyText(r), "");
    assert.equal(verdict(r, "phone", false).state, "part", why);
  }
});

test("still walking after you let go needs a fix, and it says how far", () => {
  const { r } = walk(16, (c, w) => { stopTap(c, w); holdAndLift(c, w); if (c.state().phase === "watch" && c.state().what === "lift") w.at = { x: w.at.x, z: w.at.z - 0.05 }; });
  assert.equal(r.lift, "kept moving");
  assert.equal(r.leave, "not tried");
  assert.equal(verdict(r, "phone", false).state, "fix");
  assert.match(lines(r, { ...about, device: "phone" }).join(" "), /Lifting your finger: you still moved \d+\.\d m/);
});

test("walking on when you come back to the page needs a fix, and time away is not counted as a slow picture", () => {
  const { r } = walk(16, (c, w) => { const was = w.going; tapWhenAsked(c, w); if (c.state().phase === "watch" && c.state().what === "leave") w.going = was ?? "koh-phangan/shared-table"; });
  assert.equal(r.leave, "kept moving");
  assert.equal(verdict(r, "phone", false).state, "fix");
  assert.equal(r.longest < 100, true);
});

test("movement while the page was out of sight counts too", () => {
  const { r } = walk(16, (c, w) => { stopTap(c, w); holdAndLift(c, w); if (c.state().phase === "leave" && c.state().asking) { c.hide(); w.going = null; w.at = { x: w.at.x + 3, z: w.at.z }; w.t += 5000; c.back(); } });
  assert.equal(r.leave, "kept moving");
});

test("a step you skip, or a page only covered for a moment, is not tried and never passed", () => {
  const skipped = walk(16, (c, w) => { stopTap(c, w); if (c.state().phase === "lift" || c.state().phase === "leave") c.skip(); }).r;
  assert.deepEqual([skipped.stop, skipped.lift, skipped.leave], ["stood still", "not tried", "not tried"]);
  const covered = walk(16, (c, w) => { stopTap(c, w); holdAndLift(c, w); if (c.state().phase === "leave" && c.state().asking) { c.halt("left"); w.going = null; c.back(); } }).r;
  assert.equal(covered.leave, "not tried");
  for (const r of [skipped, covered]) assert.deepEqual([verdict(r, "phone", false).state, verdict(r, "phone", false).counts], ["part", false]);
});

test("a short touch that moves you nowhere is not a lift, and taking hold again is not blamed on the village", () => {
  let short = 0;
  const { r } = walk(16, (c, w) => {
    stopTap(c, w);
    if (c.state().phase === "lift" && short < 3) { c.press(); c.lift(); short += 1; assert.equal(c.state().phase, "lift"); return; }
    if (c.state().phase === "watch" && c.state().what === "lift" && short === 3) { short += 1; c.press(); w.at = { x: w.at.x, z: w.at.z - 2 }; assert.equal(c.state().phase, "lift"); return; }
    holdAndLift(c, w); leaveAndReturn(c, w);
  });
  assert.equal(r.lift, "stood still");
});

test("a touch the phone takes away counts as a lift", () => {
  const { r } = walk(16, (c, w) => { stopTap(c, w); if (c.state().phase === "lift" && c.state().enough) c.halt("left"); holdAndLift(c, w); leaveAndReturn(c, w); });
  assert.equal(r.lift, "stood still");
});

test("nobody waits for ever: a player who does nothing still gets a result", () => {
  const { r, went } = walk(50, stopTap);
  assert.deepEqual([r.lift, r.leave], ["not tried", "not tried"]);
  assert.equal(went.length > 5, true); // it walked on, so there was always a walk to leave from
});

test("walking to another place ends the round, and it does not take you back", () => {
  const { r, went } = walk(16, (_c, w) => { if (w.t > 500 && w.t < 600) w.going = "koh-phangan/world-tree"; });
  assert.equal(r.why, "steered");
  assert.equal(went.length, 1);
});

test("a test browser or a computer never counts as a phone", () => {
  assert.equal(deviceKind({ driven: true, touch: true, width: 390, height: 844 }), "test browser");
  assert.equal(deviceKind({ touch: true, width: 844, height: 390 }), "phone");
  assert.equal(deviceKind({ touch: true, width: 820, height: 1180 }), "tablet");
  assert.equal(deviceKind({ touch: false, width: 1280, height: 800 }), "computer");
  const { r } = walk(16, tapWhenAsked);
  for (const device of ["test browser", "computer", "tablet"]) {
    assert.equal(verdict(r, device, false).counts, false);
    assert.match(lines(r, { ...about, device }).join(" "), /a real phone still needs its own check/);
  }
  assert.doesNotMatch(lines(r, { ...about, device: "phone" }).join(" "), /still needs/);
});

test("no pictures means no speed, not a made-up one", () => {
  assert.deepEqual(speedOf([]), { seconds: 0, fps: 0, longest: 0, enough: false });
  assert.equal(newCheck([]).state().phase, "done");
});

// Astra's four points, 31 Dec 2026, 8:24 AM: what must never be called good.
test("one place missing from the scene, and there is no round and no pass", () => {
  for (const id of ROUND) {
    const c = newCheck(scene.places.filter((p) => p.id !== id));
    assert.equal(c.frame(0, { x: 0, z: 0 }, null), null, id);
    const r = c.end();
    assert.equal(r.why, "no places", id);
    assert.deepEqual([verdict(r, "phone", false).state, verdict(r, "phone", false).counts], ["part", false], id);
  }
});

/** Goes away as soon as the leave step begins, before any walk, as often as the check asks. */
const leaveTooEarly = (c: Check, w: World) => { if (c.state().phase === "leave") { assert.equal(c.state().asking, false); c.hide(); w.going = null; w.t += 5000; c.back(); } };

test("leaving before you are being walked proves nothing: it asks again, and then says not tried", () => {
  const early = walk(16, (c, w) => { stopTap(c, w); holdAndLift(c, w); leaveTooEarly(c, w); }).r;
  assert.equal(early.leave, "not tried");
  assert.deepEqual([verdict(early, "phone", false).state, verdict(early, "phone", false).counts], ["part", false]);
  let first = true;
  const again = walk(16, (c, w) => { stopTap(c, w); holdAndLift(c, w); if (c.state().phase === "leave" && first) { first = false; leaveTooEarly(c, w); } else leaveAndReturn(c, w); }).r;
  assert.equal(again.leave, "stood still"); // a second, real try counts
});

test("a walk that is going nowhere is not one to leave from", () => {
  let stuck: { x: number; z: number } | null = null;
  const { r } = walk(50, (c, w) => { stopTap(c, w); holdAndLift(c, w); if (c.state().phase === "leave") { stuck ??= w.at; w.at = stuck; assert.equal(c.state().asking, false); } });
  assert.notEqual(stuck, null);
  assert.equal(r.leave, "not tried");
  assert.equal(verdict(r, "phone", false).state, "part");
});

test("one freeze of over a second is a fix, at any step, and the exact wait is shown", () => {
  for (const step of ["walk", "lift", "leave", "watch"]) {
    let froze = false;
    const { r } = walk(20, (c, w) => { if (!froze && w.t > 3000 && c.state().phase === step) { froze = true; w.t += 5000; } tapWhenAsked(c, w); });
    assert.equal(froze, true, step);
    assert.equal(r.longest, 5020, step);
    const v = verdict(r, "phone", false);
    assert.deepEqual([v.state, v.speed, v.head], ["fix", "It froze", "The picture froze on this phone"], step);
    assert.match(lines(r, { ...about, device: "phone" })[0], /longest wait 5\.020/, step);
  }
});

test("a freeze or a trip away is not taken for watching", () => {
  let hidden = false;
  const { c } = walk(16, (check, w) => {
    stopTap(check, w);
    if (check.state().phase === "watch" && !hidden) { hidden = true; check.hide(); w.t += 10000; check.back(); check.frame(w.t, w.at, null); assert.equal(check.state().phase, "watch"); }
    else if (check.state().phase === "lift") { check.skip(); check.skip(); }
  });
  assert.equal(hidden, true);
  assert.equal(c.end().longest < 100, true);
});
