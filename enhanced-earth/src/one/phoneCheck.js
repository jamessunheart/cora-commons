// One World: the phone check. By Claude, 31 Dec 2026. MIT.
// One tap, and you are walked past the fire, the table and the lodge while the picture's speed is timed. Then three stops: tap Stop walking, lift your finger, and leave the page. After each one we watch whether you really stand still.
// Plain rules with no drawing, so any version (Unreal too) can use them. phoneCheckPanel.js shows them on the web.
//   const c = newCheck(places);  every frame: const go = c.frame(ms, at, going)  go is a place id to start walking to, or null
//   c.halt("button")  the player tapped Stop walking     c.halt("left")  anything else stopped them     c.state()     c.end()  what was measured
//   c.press()  a finger went down on the walking buttons     c.lift()  it came up     c.hide()  the page went out of sight     c.back()  it can be seen again     c.skip()  leave this step out
// Every place on the round must be in the scene, leaving counts only while you are really being walked, and one freeze of over a second is a fix.

/** The round. On the last walk the player is asked to stop. */
export const ROUND = ["koh-phangan/welcome-circle", "koh-phangan/shared-table", "koh-phangan/lodge", "koh-phangan/welcome-gate"];
export const GOOD = 50, ENOUGH = 28, LONG = 250; // pictures a second, and the longest wait between two pictures (ms) that still feels smooth
export const STILL = 0.2, WATCH = 2000, LEAST = 8000; // metres you may drift after Stop, how long we watch, and how much walking a speed needs
export const HELD = 0.5; // metres you must walk under your own finger before a lift means anything
export const STALL = 1000; // one wait longer than this (ms) is a freeze, however fast the rest was
const ASK_AFTER = 1000, MOVING = 500, TRIES = 3, LEG_LIMIT = 90000, WAIT = 60000, NOT = "not tried", STOOD = "stood still", MOVED = "kept moving";

/** @param {any[]} places the places in village.scene.json @returns {any} */
export function newCheck(places) {
  const spots = ROUND.map((id) => places.find((p) => p.id === id)), whole = spots.every(Boolean), round = whole ? spots : [], last = round.length - 1; // one place missing, and there is no round
  const gaps = [], found = { stop: { is: NOT, drift: 0 }, lift: { is: NOT, drift: 0 }, leave: { is: NOT, drift: 0 } };
  // phase: walk, then lift (you hold and let go), leave (you go away while walking), away (you are gone). watch follows a stop of any kind, and what says which.
  let phase = round.length ? "walk" : "done", what = "stop", leg = -1, now = null, legAt = 0, from = null, since = 0, drift = 0, why = round.length ? "" : "no places", asking = false, here = null, holding = false, walked = 0, to = null, hid = false;
  // moved is when you last took a step, proof says you were being walked when you left, tries counts the leaves that came too early, seen is how long we really watched, worst is the longest wait on screen.
  let moved = -Infinity, proof = false, tries = 0, seen = 0, worst = 0, unseen = false;
  const done = (reason) => { phase = "done"; asking = false; why = reason; };
  const watch = (kind) => { phase = "watch"; what = kind; asking = holding = false; from = here; seen = 0; since = null; drift = 0; };
  const begin = (step) => { phase = step; since = now; asking = step === "lift"; holding = hid = false; walked = 0; to = null; moved = -Infinity; };
  const there = (p, at) => Math.hypot(p.x - at.x, p.z - at.z) <= (p.solid || 1.5) + 2.6;
  const after = () => { if (what === "stop") { if (leg === last) begin("lift"); else done("stopped early"); } else if (what === "lift") begin("leave"); else done(""); };
  return {
    frame(t, at, going) {
      if (phase === "done") return null;
      const gap = now === null || unseen ? 0 : t - now, step = here ? Math.hypot(at.x - here.x, at.z - here.z) : 0; now = t; unseen = false; // time out of sight is not a slow picture
      if (phase !== "away") worst = Math.max(worst, gap);
      if ((phase === "lift" && holding) || (phase === "leave" && to && going === to.id)) { walked += step; if (step > 0.001) moved = t; }
      here = at;
      if (phase === "watch") {
        drift = Math.max(drift, Math.hypot(at.x - from.x, at.z - from.z));
        if (since === null) since = t; else seen += Math.min(gap, LONG); // from the first picture on, and a freeze or time away is not taken for watching
        if (seen < WATCH) return null;
        if (what === "leave" && hid && !proof && drift <= STILL && ++tries < TRIES) { begin("leave"); return null; } // you left before you were being walked, so that shows nothing yet. Once more
        const is = drift > STILL ? MOVED : what === "leave" && !(hid && proof) ? NOT : STOOD; // covered for a moment is not the same as left
        found[what] = { is, drift: Math.round(drift * 100) / 100 };
        if (is === MOVED) done(""); else after();
        return null;
      }
      if (phase === "lift") { if (!holding && t - since > WAIT) begin("leave"); return null; }
      if (phase === "away") { if (!hid && t - since > WAIT) done(""); return null; }
      if (phase === "leave") {
        const led = Boolean(to && going === to.id);
        asking = led && walked >= HELD && t - moved <= MOVING; // ask only while you are really moving
        if (led) { if (t - legAt > LEG_LIMIT) done("too long"); return null; }
        if (going || (to && !there(to, at))) { done("steered"); return null; }
        if (t - since > WAIT) { done(""); return null; }
        const next = round.findIndex((p) => p === to) + 1; // not there yet when the page is left, so walk on to the next place
        to = round.slice(next).concat(round.slice(0, next)).find((p) => !there(p, at)) || null;
        if (!to) { done(""); return null; }
        legAt = t;
        return to.id;
      }
      if (leg >= 0 && gap > 0) gaps.push(gap);
      if (leg >= 0 && going === round[leg].id) {
        if (t - legAt > LEG_LIMIT) { done("too long"); return null; }
        asking = leg === last && t - legAt >= ASK_AFTER;
        return null;
      }
      if (leg >= 0) { // the walk is over: you are there, or something else took you
        if (going || !there(round[leg], at)) { done("steered"); return null; }
        if (leg === last) { done("no stop"); return null; }
      }
      leg += 1; legAt = t; return round[leg].id;
    },
    halt(by) {
      if (phase === "walk") { if (by !== "button" || !here) done("left"); else watch("stop"); }
      else if (phase === "lift") { if (holding) this.lift(); else if (by !== "button") done("left"); }
      else if (phase === "leave") { if (by === "button") done("stopped early"); else { proof = asking; from = here; since = now; phase = "away"; asking = false; } }
    },
    press() {
      if (phase === "lift" && !holding) { holding = true; walked = 0; }
      else if (phase === "watch" && what === "lift") { begin("lift"); holding = true; } // you took hold again, so that lift is not judged
      else if (phase === "watch" && drift <= STILL) done("steered");
    },
    lift() { if (phase === "lift" && holding) { if (walked >= HELD) watch("lift"); else holding = false; } },
    hide() { unseen = true; if (phase === "leave") this.halt("left"); if (phase === "away") hid = true; },
    back() { unseen = true; if (phase === "away") { const at = from; watch("leave"); from = at; } }, // measured from where you were when you left
    skip() { if (phase === "lift") begin("leave"); else if (phase === "leave" || phase === "away") done(""); },
    state: () => ({ phase, what, leg: Math.max(0, leg), of: round.length, to: round[Math.max(0, leg)]?.id ?? null, asking, holding, enough: walked >= HELD, again: tries > 0 }),
    end: () => ({ ...speedOf(gaps), longest: Math.round(worst), stop: found.stop.is, drift: found.stop.drift, lift: found.lift.is, liftDrift: found.lift.drift, leave: found.leave.is, leaveDrift: found.leave.drift, why }),
  };
}

/** @param {number[]} gaps milliseconds between one picture and the next. Every wait counts, long ones too. */
export function speedOf(gaps) {
  const time = gaps.reduce((a, b) => a + b, 0);
  return { seconds: Math.round(time / 1000), fps: time ? Math.round((gaps.length * 1000) / time) : 0, longest: Math.round(gaps.reduce((a, b) => Math.max(a, b), 0)), enough: time >= LEAST };
}

/** What this is running on. A browser driven by a test never counts as a phone. Only the kind is kept: no model, name or address.
 * @param {{ driven?: boolean, touch?: boolean, width: number, height: number }} d @returns {"test browser" | "phone" | "tablet" | "computer"} */
export function deviceKind(d) {
  if (d.driven) return "test browser";
  if (!d.touch) return "computer";
  return Math.min(d.width, d.height) < 620 ? "phone" : "tablet";
}

/** The plain result. moved is the player's own answer: did it ever move when you didn't want it to?
 * One freeze over STALL is a fix, even when the average is fast.
 * state is "good", "slow", "fix" or "part". Only a real phone can be good for the phone check.
 * @param {any} r from end() @param {string} device @param {boolean | null} moved */
export function verdict(r, device, moved) {
  const froze = r.longest > STALL, speed = froze ? "It froze" : !r.enough ? "Not walked for long enough to say" : r.fps >= GOOD && r.longest <= LONG ? "Smooth" : r.fps >= ENOUGH ? "Good enough" : "Too slow";
  const all = [r.stop, r.lift, r.leave], state = all.includes(MOVED) || moved || froze ? "fix" : !r.enough || all.includes(NOT) || moved === null ? "part" : r.fps < ENOUGH ? "slow" : "good";
  const head = state === "fix" ? (all.includes(MOVED) || moved ? "It moved when it shouldn't" : `The picture froze on this ${device}`) : state === "slow" ? `Too slow on this ${device}` : state === "part" ? "Only part of the check is done" : `It runs well on this ${device}`;
  return { state, speed, head, counts: device === "phone" && state !== "part" };
}

const WHY = { "stopped early": "You stopped early, so the round ended there.", "no stop": "You reached the end before tapping Stop walking.", steered: "You walked somewhere else, so the round ended there.", left: "The page was left or covered before that step, so the round ended there.", "too long": "One walk took too long, so the round ended there.", "no places": "Not every place for this round is in the scene, so nothing was checked." };
/** One line on why a round ended early, or "". */
export const whyText = (r) => WHY[r.why] || "";

const said = (is, drift) => is === STOOD ? "worked, you stood still" : is === MOVED ? `you still moved ${drift.toFixed(1)} m after it` : "not tried";

/** The lines a player sees, and the same lines they can choose to pass on. Nothing is sent by this file.
 * @param {any} r @param {{ device: string, moved: boolean | null, where: string, scene?: string, loadMs?: number, lighter?: boolean, standIns?: number }} about @returns {string[]} */
export function lines(r, about) {
  const v = verdict(r, about.device, about.moved);
  return [
    `Speed: ${v.speed}. ${r.fps} ${r.fps === 1 ? "picture" : "pictures"} a second over ${r.seconds} seconds of walking, longest wait ${(r.longest / 1000).toFixed(3)}\u00a0s.`,
    `Stop walking: ${said(r.stop, r.drift)}.`,
    `Lifting your finger: ${said(r.lift, r.liftDrift)}.`,
    `Leaving the page and coming back: ${said(r.leave, r.leaveDrift)}.`,
    `Moved when not wanted: ${about.moved === null ? "not answered" : about.moved ? "yes" : "no"}.`,
    ...(about.loadMs ? [`Opened in ${(about.loadMs / 1000).toFixed(1)}\u00a0s.`] : []),
    ...(about.lighter ? ["It switched to a lighter picture to keep up."] : []),
    ...(about.standIns ? [`${about.standIns} pieces were simple stand-ins, so the finished village is heavier than this.`] : []),
    `Checked on a ${about.device}, ${about.where}${about.scene ? `, scene ${about.scene}` : ""}.`,
    ...(about.device === "phone" ? [] : [`This was a ${about.device}, so a real phone still needs its own check.`]),
  ];
}
