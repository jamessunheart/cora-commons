import assert from "node:assert/strict";
import test from "node:test";
import { freshPress, stopWhen } from "../../src/one/stop.js";
import "./view.test.ts"; // these run with this file, so the long test line in package.json stays the same
import "./solid.test.ts";
import "./trunks.test.ts";
import "./errand.test.ts";
import "./crowd.test.ts";

test("Escape, leaving the window, hiding the page and a lost touch each stop you", () => {
  const win = new EventTarget(), doc = Object.assign(new EventTarget(), { hidden: false });
  let stops = 0;
  const end = stopWhen(win, doc, () => { stops += 1; });
  const key = (name: string) => win.dispatchEvent(Object.assign(new Event("keydown"), { key: name }));
  key("w");
  assert.equal(stops, 0, "a walking key does not stop you");
  key("Escape");
  assert.equal(stops, 1);
  for (const name of ["blur", "pagehide", "pointercancel"]) win.dispatchEvent(new Event(name));
  assert.equal(stops, 4);
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(stops, 4, "coming back is not a stop, and it starts nothing");
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(stops, 5);
  end();
  key("Escape");
  win.dispatchEvent(new Event("blur"));
  assert.equal(stops, 5);
});

test("a key still held after a stop does not set you walking again", () => {
  assert.equal(freshPress({ repeat: false }, false), true);
  assert.equal(freshPress({ repeat: true }, true), true);
  assert.equal(freshPress({ repeat: true }, false), false);
});
