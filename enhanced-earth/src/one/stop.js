// One World: when you stop walking. By Claude, 30 Dec 2026. MIT.
// You walk because you asked to, and you stop the moment you ask, or the moment we can't be sure you still want to. Nothing here ever starts you again.
// Plain rules with no drawing. For Unreal: call the same stop on the same five things.

/** Calls stop() on Escape, when the window loses focus, when the page is hidden, when it is left, and when a touch is taken away by the phone.
 * Returns a function that ends the listening.
 * @param {any} win @param {any} doc @param {() => void} stop @returns {() => void} */
export function stopWhen(win, doc, stop) {
  const key = (e) => { if (e.key === "Escape") stop(); }, hidden = () => { if (doc.hidden) stop(); };
  const on = [[win, "keydown", key], [win, "blur", stop], [win, "pagehide", stop], [win, "pointercancel", stop], [doc, "visibilitychange", hidden]];
  for (const [at, name, does] of on) at.addEventListener(name, does);
  return () => { for (const [at, name, does] of on) at.removeEventListener(name, does); };
}

/** A key held down sends itself again and again. After a stop those repeats must not set you walking: only a fresh press does.
 * @param {{ repeat?: boolean }} event @param {boolean} held whether we still count that key as down @returns {boolean} */
export const freshPress = (event, held) => held || !event.repeat;
