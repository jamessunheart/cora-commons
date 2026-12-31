// One World: the phone check on screen. By Claude, 31 Dec 2026. MIT. The rules are in phoneCheck.js.
// The same panel works in the web version and on the village page. Nothing leaves the page unless the player taps a button that says so.
//   const c = mountCheck({ host, places, where, goTo, going, stop, at, stats, loadMs, send, pad, holdText });   c.halt("button" | "left")   c.running()   c.close()
import { deviceKind, lines, newCheck, verdict, whyText } from "./phoneCheck.js";

const CSS = `
.pchk{font-size:16px;line-height:1.4;color:#12302f}.pchk [hidden]{display:none!important}
.pchk button{font:inherit;font-weight:700;min-height:46px;padding:8px 16px;border:0;border-radius:23px;background:#ffe08a;color:#12302f;cursor:pointer}.pchk button.quiet{background:#e9e2cf}.pchk button:focus-visible{outline:3px solid #e8731f;outline-offset:2px}
.pchk-open{position:absolute;z-index:2;left:var(--pchk-left,12px);right:var(--pchk-right,auto);bottom:var(--pchk-bottom,16px);box-shadow:0 3px 0 #0003}
.pchk-strip{position:absolute;z-index:3;left:12px;right:12px;margin:auto;width:fit-content;max-width:calc(100% - 24px);box-sizing:border-box;bottom:var(--pchk-strip,132px);padding:8px 18px;border-radius:22px;background:#12302fee;color:#fff;text-align:center;pointer-events:none}.pchk-strip button{pointer-events:auto;display:block;margin:0 auto;padding:6px 14px;font-size:15px}.pchk .pchk-strip button.quiet{background:none;text-decoration:underline}.pchk-strip.ask{background:#ffe08a;color:#12302f;font-size:19px;font-weight:700}
.pchk-card{position:absolute;z-index:6;left:12px;right:12px;margin:auto;bottom:16px;box-sizing:border-box;max-width:440px;max-height:calc(100% - 32px);overflow:auto;padding:18px 20px;border-radius:18px;background:#fffdf4;box-shadow:0 8px 32px #0006;user-select:text;-webkit-user-select:text}
.pchk-card h2{margin:0 0 6px;font-size:23px;line-height:1.2}.pchk-card p{margin:0 0 12px}.pchk-card ul{margin:0 0 14px;padding:0;list-style:none}.pchk-card li{padding:7px 0;border-top:1px solid #12302f22;overflow-wrap:anywhere}.pchk-row{display:flex;flex-wrap:wrap;gap:8px}`;

const KEYS = ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"];

/** stop() stands the player still. The check calls it only for a walk it started itself.
 * pad is a selector for the walking buttons or stick, and holdText tells the player to hold it. While they are needed, host has data-pchk-hold.
 * send(text, state) may be left out. It runs only when the player taps "Send to the builders".
 * @param {any} o @returns {{ halt(by: string): void, running(): boolean, close(): void }} */
export function mountCheck({ host, places, where, goTo, going, stop, at, stats, loadMs = 0, send = null, pad = "", holdText = "Hold Ahead" }) {
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const about = { touch: matchMedia("(pointer: coarse)").matches, width: screen.width, height: screen.height }, held = deviceKind(about), device = deviceKind({ ...about, driven: navigator.webdriver });
  const open = el("button", { type: "button", className: "pchk-open", textContent: held === "computer" ? "Check the speed" : `Check this ${held}` });
  const strip = el("div", { className: "pchk-strip", hidden: true }), card = el("section", { className: "pchk-card", hidden: true, ariaLabel: "Result of the check" });
  strip.setAttribute("role", "status"); card.tabIndex = -1;
  const root = el("div", { className: "pchk" }, el("style", { textContent: CSS }), open, strip, card); host.append(root);
  const nameOf = Object.fromEntries(places.map((p) => [p.id, p.name]));
  let check = null, on = true, shown = "", finger = null, own = null;
  const letGo = () => { if (own && going() === own) stop(); own = null; }; // a walk you chose yourself goes on
  const said = el("span"), skip = el("button", { type: "button", className: "quiet", textContent: "Skip this step", hidden: true, onclick: () => { check?.skip(); letGo(); } }); strip.append(said, skip);

  const show = () => {
    const s = check.state(), mine = s.phase === "lift" || s.phase === "leave" || s.phase === "away", text = s.phase === "walk" ? (s.asking ? "Tap Stop walking now" : `Just watch. Walk ${s.leg + 1} of ${s.of}${nameOf[s.to] ? `: ${nameOf[s.to]}` : ""}`)
      : s.phase === "watch" ? "Watching that you stand still…" : s.phase === "lift" ? (s.holding ? (s.enough ? "Now let go" : "Keep holding…") : `${holdText} to walk, then let go`)
        : s.phase === "leave" && !s.asking ? (s.again ? "That was a little early. Walking again first…" : "Walking a little first…")
          : held === "computer" ? "Open another tab, then come back" : "Go to your home screen, then come back here";
    if (text !== shown) { shown = said.textContent = text; strip.classList.toggle("ask", s.asking || s.phase === "lift" || s.phase === "away"); skip.hidden = !mine || s.holding; }
    host.toggleAttribute("data-pchk-hold", s.phase === "lift" || (s.phase === "watch" && s.what === "lift"));
  };
  const tick = (t) => {
    if (!on || !check) return;
    const go = check.frame(t, at(), going()); if (go) { own = go; goTo(go); }
    if (check.state().phase === "done") { const r = check.end(); check = null; letGo(); strip.hidden = true; host.removeAttribute("data-pchk-hold"); ask(r); return; }
    show(); requestAnimationFrame(tick);
  };
  // Our own ears for the finger, apart from the walking buttons: if they miss the lift, the drift shows it.
  const onPad = (e) => pad && e.target instanceof Element && e.target.closest(pad);
  const down = (e) => { if (finger === null && onPad(e)) { finger = e.pointerId; check?.press(); } }, up = (e) => { if (e.pointerId === finger) { finger = null; check?.lift(); } };
  const keyDown = (e) => { if (!e.repeat && KEYS.includes(e.key.toLowerCase())) check?.press(); }, keyUp = (e) => { if (KEYS.includes(e.key.toLowerCase())) check?.lift(); };
  const seen = () => { if (document.hidden) { finger = null; check?.hide(); } else check?.back(); }, focus = () => { if (!document.hidden) check?.back(); };
  const ears = [[window, "pointerdown", down], [window, "pointerup", up], [window, "pointercancel", up], [window, "keydown", keyDown], [window, "keyup", keyUp], [window, "focus", focus], [document, "visibilitychange", seen]];
  for (const [at, name, does] of ears) at.addEventListener(name, does, true);
  const start = () => { shown = ""; card.hidden = open.hidden = true; strip.hidden = false; check = newCheck(places); requestAnimationFrame(tick); };
  const button = (textContent, onclick, className = "") => el("button", { type: "button", textContent, onclick, className });
  const shut = () => { card.hidden = true; open.hidden = false; open.focus({ preventScroll: true }); };
  const put = (...kids) => { card.replaceChildren(...kids); card.hidden = false; card.focus({ preventScroll: true }); };

  function ask(r) {
    put(el("h2", { textContent: "One question" }), el("p", { textContent: "Since you opened the village, did it ever move when you didn't want it to?" }),
      el("div", { className: "pchk-row" }, button("No", () => result(r, false)), button("Yes", () => result(r, true)), button("Skip", () => result(r, null), "quiet")));
  }
  function result(r, moved) {
    const s = stats(), v = verdict(r, device, moved), found = lines(r, { device, moved, where, scene: s.version, loadMs, lighter: s.light, standIns: s.standIns?.length || 0 }), text = [v.head + ".", ...found].join("\n");
    const note = el("p", { textContent: "" }); note.setAttribute("role", "status");
    const copy = button("Copy the result", async () => { try { await navigator.clipboard.writeText(text); note.textContent = "Copied."; } catch { note.textContent = "Copying is not allowed here. Press and hold the text instead."; } }, send ? "quiet" : "");
    const pass = send && button("Send to the builders", async () => { pass.disabled = true; note.textContent = "Sending…"; try { await send(text, v.state); note.textContent = "Sent. The builders read it when their next session starts."; } catch (e) { pass.disabled = false; note.textContent = typeof e === "string" ? e : "That didn't go through. Nothing was sent."; } });
    put(el("h2", { textContent: v.head }), ...(whyText(r) ? [el("p", { textContent: whyText(r) })] : []), el("ul", {}, ...found.map((textContent) => el("li", { textContent }))),
      el("div", { className: "pchk-row" }, ...(pass ? [pass] : []), copy, button("Try again", start, "quiet"), button("Close", shut, "quiet")), note);
  }
  open.onclick = start;
  return { halt: (by) => { if (check) check.halt(by); }, running: () => Boolean(check), close: () => { on = false; if (check) { check = null; letGo(); } for (const [at, name, does] of ears) at.removeEventListener(name, does, true); host.removeAttribute("data-pchk-hold"); root.remove(); } };
}
