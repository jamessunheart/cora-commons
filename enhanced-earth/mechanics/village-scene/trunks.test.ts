import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { hides, seeThrough, trunkAt, trunkSpots } from "../../src/one/trunks.js";

const arrays = (g: THREE.BufferGeometry): [ArrayLike<number>, ArrayLike<number>] => [g.attributes.position.array, g.index!.array];

test("a leaning trunk is found where it stands at your height, not in the middle of the piece", () => {
  const g = new THREE.CylinderGeometry(0.3, 0.3, 6, 12).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0.5, 0, 0, 0)).translate(1.5, 3, 0); // x = height / 2
  const low = trunkAt(...arrays(g), 0.2, 0.8)!, high = trunkAt(...arrays(g), 4, 5)!;
  assert.ok(Math.abs(low.x - 0.25) < 0.02 && Math.abs(low.z) < 0.02 && low.r > 0.4 && low.r < 0.5, JSON.stringify(low));
  assert.ok(Math.abs(high.x - 2.25) < 0.02, JSON.stringify(high));
  assert.equal(trunkAt(...arrays(g), 7, 8), null, "nothing at that height");
});

test("copies turn and grow the same way as the drawn ones", () => {
  const trunk = { x: 1, z: 0.4, r: 0.3 }, [[x, z, r]] = trunkSpots(trunk, [{ x: 5, z: -2, s: 1.5, yaw: 0.9 }]);
  const drawn = new THREE.Vector3(1, 0, 0.4).multiplyScalar(1.5).applyEuler(new THREE.Euler(0, 0.9, 0)).add(new THREE.Vector3(5, 0, -2));
  assert.ok(Math.abs(x - drawn.x) < 1e-6 && Math.abs(z - drawn.z) < 1e-6 && Math.abs(r - 0.45) < 1e-9);
  assert.deepEqual(trunkSpots(null, [{ x: 0, z: 0, s: 1, yaw: 0 }]), []);
});

test("only what stands between the view and you is left out, and never all of it", () => {
  const eye = { x: 0, y: 2.2, z: 6 }, body = { x: 0, y: 0.9, z: 0 };
  const between = hides(eye, body, { x: 0, y: 1.3, z: 2 });
  assert.ok(between > 0.8 && between < 1, `${between}`);
  assert.equal(hides(eye, body, { x: 0, y: 0.9, z: -0.5 }), 0, "behind you");
  assert.equal(hides(eye, body, { x: 3, y: 1.3, z: 2 }), 0, "beside you");
  assert.equal(hides(eye, body, { x: 0, y: 1.3, z: 7 }), 0, "behind the view");
  assert.ok(hides(eye, body, { x: 0, y: 4, z: 2 }) === 0, "the top of the tree stays");
  assert.ok(hides(eye, body, { x: 0, y: 0.1, z: 1 }) > 0.8, "no stump under your feet");
});

test("trunks and leaves get the rule once each, keep their own changes, and nothing else is touched", () => {
  const group = new THREE.Group(), geo = new THREE.BoxGeometry();
  const add = (name: string, m: THREE.Material) => { const o = new THREE.InstancedMesh(geo, m, 1); o.name = name; group.add(o); };
  const leaf = new THREE.MeshStandardMaterial(), wood = new THREE.MeshStandardMaterial(), stone = new THREE.MeshStandardMaterial(); let wind = 0;
  leaf.onBeforeCompile = () => { wind += 1; };
  add("leaves", leaf); add("leaves", leaf); add("trunks", wood); add("stones", stone);
  const rule = seeThrough(THREE, group), shader = { uniforms: {} as any, fragmentShader: THREE.ShaderLib.standard.fragmentShader, vertexShader: "" };
  assert.equal(rule.count, 2);
  leaf.onBeforeCompile(shader as any, null as any);
  assert.equal(wind, 1);
  assert.match(shader.fragmentShader, /discard;/);
  assert.notEqual(leaf.customProgramCacheKey(), wood.customProgramCacheKey());
  assert.ok(!stone.onBeforeCompile.toString().includes("uBody"));
  const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 2, 6); cam.lookAt(0, 1, 0);
  rule.at(new THREE.Vector3(0, 1, 0), cam);
  assert.ok(shader.uniforms.uBody.value.z < -6 && shader.uniforms.uBody.value.w === 1);
  rule.at(null);
  assert.equal(shader.uniforms.uBody.value.w, 0, "off for the agreed camera spots");
});
