import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { blockAt, clearTo, clearView, solidCells } from "../../src/one/view.js";

const piece = (geo: THREE.BufferGeometry, x: number, z: number, yaw = 0, scale = 1) => blockAt(solidCells(geo.attributes.position.array, geo.index!.array), { x, y: 0, z, yaw, scale });
const house = () => piece(new THREE.BoxGeometry(6, 5, 6).translate(0, 2.5, 0), 0, 0); // hollow, like the lodge: only its walls, floor and roof
const eye = (x: number, z: number) => ({ x, y: 1.45, z }), ground = () => 0.8;
const settle = (view: ReturnType<typeof clearView>, focus: any, want: any, dt = 0.05) => { let q: any; for (let i = 0; i < 120; i += 1) q = view.at(focus, want, dt); return q; };

test("with nothing in the way the view stays exactly where it was", () => {
  const want = { x: 0, y: 2.7, z: 20 };
  assert.deepEqual(clearView([house()], ground).at(eye(0, 14), want, 0.05), { ...want, far: Math.hypot(6, 1.25), share: 1 });
  assert.equal(clearTo([], eye(0, 0), want), Math.hypot(20, 1.25));
});

test("beside a building the camera stays outside it, whichever way you look", () => {
  const blocks = [house()];
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2, me = eye(0, 4);
    const q = settle(clearView(blocks, ground), me, { x: Math.sin(a) * 6.3, y: 2.7, z: 4 + Math.cos(a) * 6.3 });
    assert.ok(Math.abs(q.x) > 3 || Math.abs(q.z) > 3 || q.y > 5, `turn ${i}: ${q.x.toFixed(2)}, ${q.y.toFixed(2)}, ${q.z.toFixed(2)}`);
    assert.ok(q.far >= 0.35 && q.y >= 0.8);
  }
});

test("a turned and scaled building is where it looks, and a slanted wall counts too", () => {
  const turned = [piece(new THREE.BoxGeometry(2, 2, 0.1).translate(0, 1, 0), 0, 0, Math.PI / 4, 3)];
  assert.ok(clearTo(turned, eye(2, 2), eye(-3, -3)) < 3, "through the wall");
  assert.ok(clearTo(turned, eye(2, 2), eye(-3, 2)) < 3.5, "through it at a slant");
  assert.equal(clearTo(turned, eye(3, 3), eye(6, 0)), Math.hypot(3, 3), "along its front");
});

test("a thin post does not move the view, unless the camera would stand in it", () => {
  const post = [piece(new THREE.BoxGeometry(0.15, 4, 0.15).translate(0, 2, 0), 0, 0)];
  assert.equal(clearTo(post, eye(0, 3), eye(0, -3)), 6);
  assert.ok(clearTo(post, eye(0, 3), eye(0, 0)) < 2.8);
});

test("it prefers looking over something low to coming very close", () => {
  const rock = [piece(new THREE.BoxGeometry(4, 2.2, 1).translate(0, 1.1, 0), 0, 0)];
  const q = settle(clearView(rock, ground), eye(0, 2), { x: 0, y: 2.7, z: -4.2 });
  assert.ok(q.far > 5 && q.y > 3.5, `${q.far} ${q.y}`);
});

test("the view moves in quickly, moves out gently, and does not jump", () => {
  const view = clearView([piece(new THREE.BoxGeometry(12, 9, 0.4).translate(0, 4.5, 0), 0, 0)], ground);
  const back = (z: number) => ({ x: 0, y: 2.7, z: z - 6.2 });
  settle(view, eye(0, 1.5), back(1.5));
  const near = view.at(eye(0, 1.5), back(1.5), 0.016).far;
  assert.ok(near < 2, String(near));
  let last = near;
  for (let i = 1; i <= 120; i += 1) { const z = 1.5 + i * 0.055, q = view.at(eye(0, z), back(z), 0.016); assert.ok(Math.abs(q.far - last) < 0.35, `step ${i}: ${last} to ${q.far}`); last = q.far; }
  assert.ok(last > 5);
});
