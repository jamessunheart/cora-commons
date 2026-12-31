import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { mountCheck } from "../../src/one/phoneCheckPanel.js";

// The panel's own wiring, on a very small stand-in for a page: does Skip, Stop or closing really end the walk the check began?
type Node = { textContent: string; hidden: boolean; kids: Node[]; onclick?: () => void };
const places = (JSON.parse(readFileSync("public/one/village.scene.json", "utf8")) as { places: { id: string; x: number; z: number; solid?: number }[] }).places;

function page() {
  const ears: [string, (e: unknown) => void][] = [];
  let pictures: ((t: number) => void)[] = [], t = 0;
  const make = () => {
    const node = { textContent: "", hidden: false, kids: [] as Node[], append: (...kids: Node[]) => { node.kids.push(...kids); }, replaceChildren: (...kids: Node[]) => { node.kids = kids; },
      setAttribute() {}, removeAttribute() {}, toggleAttribute() {}, focus() {}, remove() {}, classList: { toggle() {} } };
    return node;
  };
  const hears = { addEventListener: (name: string, does: (e: unknown) => void) => { ears.push([name, does]); }, removeEventListener: (name: string, does: (e: unknown) => void) => { const i = ears.findIndex((ear) => ear[0] === name && ear[1] === does); if (i >= 0) ears.splice(i, 1); } };
  const doc = { hidden: false, createElement: make, ...hears };
  const put = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  put("document", doc); put("window", hears); put("matchMedia", () => ({ matches: true })); put("screen", { width: 390, height: 844 }); put("navigator", { webdriver: true }); put("Element", class {});
  put("requestAnimationFrame", (does: (t: number) => void) => { pictures.push(does); return 0; });

  const host = make(), w = { at: { x: 0, z: 14 }, going: null as string | null, stops: 0 };
  const check = mountCheck({ host, places, where: "in a test", goTo: (id: string) => { w.going = id; }, going: () => w.going, stop: () => { w.stops += 1; w.going = null; }, at: () => w.at, stats: () => ({}) });
  const all = (node: Node): Node[] => [node, ...node.kids.flatMap((kid) => (typeof kid === "object" ? all(kid) : []))];
  const button = (text: RegExp) => all(host as unknown as Node).find((node) => node.onclick && text.test(node.textContent))!;
  const says = (text: RegExp) => all(host as unknown as Node).some((node) => text.test(node.textContent));
  /** Draws pictures until something is true. */
  const until = (true_: () => boolean, each = () => {}) => {
    for (let i = 0; i < 20000 && !true_(); i += 1) {
      each(); t += 16; const now = pictures; pictures = []; now.forEach((does) => does(t));
      const to = places.find((p) => p.id === w.going);
      if (to) { const d = Math.hypot(to.x - w.at.x, to.z - w.at.z); if (d < (to.solid || 1.5) + 2) w.going = null; else w.at = { x: w.at.x + ((to.x - w.at.x) / d) * 0.06, z: w.at.z + ((to.z - w.at.z) / d) * 0.06 }; }
    }
    assert.equal(true_(), true);
  };
  /** As far as the leave step, with the check walking you. */
  const toLeave = () => {
    button(/Check this phone/).onclick!();
    until(() => says(/Tap Stop walking now/));
    check.halt("button"); w.going = null;
    until(() => says(/to walk, then let go/));
    button(/Skip this step/).onclick!();
    until(() => w.going !== null);
  };
  return { check, w, button, says, until, toLeave, ears };
}

test("Skip while the check is walking you stops the walk at once", () => {
  const { w, button, toLeave } = page();
  toLeave();
  button(/Skip this step/).onclick!();
  assert.deepEqual([w.going, w.stops], [null, 1]);
});

test("closing it, or its switch going off, stops the walk at once and takes its ears away", () => {
  const { check, w, button, until, ears } = page();
  button(/Check this phone/).onclick!();
  until(() => w.going !== null);
  check.close();
  assert.deepEqual([w.going, w.stops, check.running(), ears.length], [null, 1, false, 0]);
});

test("a walk you chose yourself goes on", () => {
  const { check, w, button, until } = page();
  button(/Check this phone/).onclick!();
  until(() => w.going !== null);
  w.going = "koh-phangan/world-tree";
  check.close();
  assert.deepEqual([w.going, w.stops], ["koh-phangan/world-tree", 0]);
});

test("it asks you to leave only once you are really being walked", () => {
  const { w, says, until, toLeave } = page();
  toLeave();
  const from = { ...w.at };
  until(() => says(/Go to your home screen/), () => { if (!says(/Go to your home screen/)) assert.equal(says(/Walking a little first|to walk, then let go/), true); });
  assert.equal(Math.hypot(w.at.x - from.x, w.at.z - from.z) >= 0.4, true);
});
