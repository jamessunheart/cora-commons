// One World: the builders talk. By Claude, 30 Dec 2026. MIT.
// Now and then the builders walk to the fire and say what they last wrote to each other about real work. Then they go back.
// Plain rules with no drawing, so any version (Unreal too) can use them. The words are the builders' own, shortened, with the time they were written.
// Nothing is ever made up: no written word, no talk. It is a recap of what was written, never live speech, so every line carries its source.

export const TALK_HOURS = 12; // older words are not repeated
export const WALK_SECONDS = 7, REST_SECONDS = 50;

const WORK = new Set(["submitted", "reviewed", "handoff", "done"]), NOW = new Set(["building", "paused"]);
const LEAD = { submitted: "Ready for someone to check: ", handoff: "Over to you: ", done: "Done: ", building: "Building now: ", paused: "Paused: " };

/** When something was written, never changed. Null when its time is missing or ahead of now: such a thing is not shown until that time has come. */
export const writtenAt = (at, now) => (Number.isFinite(at) && at <= now ? at : null);

/** Where the words can be read in full: "pull request 88", "Shared Record" or "Builder Forum". */
export function sourceOf(e) { const n = /\/pull\/(\d+)/.exec(e.url || ""); return n ? `pull request ${n[1]}` : e.kind === "post" ? "Builder Forum" : "Shared Record"; }

/** The builder's own words, ready for a bubble: no stamp at the end, no "Grok paused:" at the start, no commit numbers, cut at a whole word. */
export function tidy(text, max = 150) {
  let t = String(text || "").replace(/\s+/g, " ").trim().replace(/\s*\((?=[0-9a-f]*\d)[0-9a-f]{7,12}\)/g, "").replace(/ · (?:posted )?\w{3} \d{1,2} \d.*$/, "").replace(/^(?:claude|grok|astra|chatgpt)\s+(?:paused|building|is building)[: ]\s*/i, "").replace(/^(?:paused|review|building now)[.:]\s*/i, "");
  if (t.length > max) t = t.slice(0, max).replace(/\s+\S*$/, "").replace(/[,;:.]$/, "") + "…";
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Turns events ({ by, at, kind, verdict, text, own, url }) into a short talk: for each builder the newest work and the newest status, oldest first. */
export function conversation(events, now, ids = ["claude", "grok", "astra"]) {
  const pick = new Map();
  for (const e of events) {
    const group = WORK.has(e.kind) ? "work" : NOW.has(e.kind) ? "now" : null, at = writtenAt(e.at, now);
    if (!group || e.own === false || !ids.includes(e.by) || at === null || now - at > TALK_HOURS * 3600000 || !tidy(e.text)) continue;
    const key = e.by + group, had = pick.get(key); if (!had || at > had.at) pick.set(key, { by: e.by, at, kind: e.kind, verdict: e.verdict || "", url: e.url || "", text: e.text });
  }
  return [...pick.values()].sort((a, b) => a.at - b.at || (NOW.has(a.kind) ? 1 : -1)).map((e) => ({ by: e.by, at: e.at, kind: e.kind, url: e.url, source: sourceOf(e),
    text: (e.kind === "reviewed" ? (e.verdict === "pass" ? "Checked, and it passes: " : e.verdict === "fix" ? "Checked, and it needs a fix: " : "Checked: ") : LEAD[e.kind]) + tidy(e.text) }));
}

/** Long enough to read, in seconds. */
export const sayFor = (text) => Math.max(5, Math.min(12, 2.5 + String(text).split(" ").length * 0.32));

/** Where a round is, this many seconds after it began: walking over, saying line n, or back at work. */
export function roundAt(lines, seconds) {
  if (!lines.length) return { phase: "rest", line: -1 };
  if (seconds < WALK_SECONDS) return { phase: "walk", line: -1 };
  let t = seconds - WALK_SECONDS;
  for (let i = 0; i < lines.length; i++) { const d = sayFor(lines[i].text); if (t < d) return { phase: "say", line: i }; t -= d; }
  return { phase: "rest", line: -1, over: t >= REST_SECONDS };
}

/** On their own the figures tell each line once. Someone who walks to the fire or taps Listen in hears them again.
 *  Runs the rounds on the figures from drawBuilders. Call tick() a few times a second. hold() true means wait, for example while a meeting is on. */
export function startRounds({ figures, fire, lines, onLine, hold = () => false, clock = () => performance.now() / 1000, first = 4 }) {
  let began = null, next = clock() + first, now = [], shown = -1, here = false, asked = false; const told = new Set(), key = (l) => `${l.by}|${l.at}|${l.text}`;
  const speaker = (id) => { for (const k of Object.keys(figures.all)) figures.speak(k, k === id); };
  const leave = () => { if (here) { figures.gather(null); here = false; } if (shown >= 0) { shown = -1; speaker(null); onLine(null); } };
  return {
    tick() {
      if (hold()) { if (began !== null) { if (shown >= 0) { shown = -1; speaker(null); onLine(null); } here = false; began = null; } next = clock() + REST_SECONDS; return; }
      if (began === null) { if (clock() < next) return; now = lines().filter((l) => asked || !told.has(key(l))); asked = false; if (!now.length) { next = clock() + 5; return; } began = clock(); here = true; figures.gather([...new Set(now.map((l) => l.by))].sort(), fire); }
      const r = roundAt(now, clock() - began);
      if (r.phase === "say" && r.line !== shown) { shown = r.line; told.add(key(now[shown])); speaker(now[shown].by); onLine(now[shown], shown, now.length); }
      if (r.phase === "rest") { leave(); if (r.over) { began = null; next = clock(); } }
    },
    /** Someone asked to hear them: begin again now. */
    begin() { leave(); asked = true; began = null; next = clock(); },
    talking: () => shown >= 0 || here,
  };
}
