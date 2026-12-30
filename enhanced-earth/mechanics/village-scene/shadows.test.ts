import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { patch, sortCasters, standing } from "../../src/one/shadows.js";
import { person } from "../../src/one/window.js";

const block = () => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)); mesh.castShadow = true; return mesh; };
const sunCamera = () => { const camera = new THREE.OrthographicCamera(-36, 36, 34, -30, 5, 150); camera.position.set(3, 70, 0); camera.lookAt(3, 0, 0); camera.updateMatrixWorld(); return camera; };

test("people are drawn again each frame, and nothing else is", () => {
  const world = new THREE.Group();
  const roof = block(), quiet = block(), hidden = block(), man = person(THREE);
  quiet.castShadow = false;
  hidden.visible = false;
  world.add(roof, quiet, hidden, man);
  const { people, still } = sortCasters(world);
  assert.deepEqual(still, [roof]);
  assert.equal(people.length, 1);
  assert.equal(people[0].figure, man);
  assert.equal(people[0].meshes.length > 10, true, "head, body, arms and legs");
});

test("a standing piece that appears, leaves or moves asks for a fresh drawing", () => {
  const world = new THREE.Group();
  const roof = block(), tree = block();
  world.add(roof, tree);
  const now = () => { world.updateMatrixWorld(true); return standing(sortCasters(world).still); };
  const first = now();
  assert.equal(now(), first);
  tree.position.x = 0.04;
  assert.equal(now(), first, "a boat rocking a few centimetres does not");
  tree.position.x = 0.5;
  assert.notEqual(now(), first);
  tree.position.x = 0;
  tree.visible = false;
  assert.notEqual(now(), first);
});

test("a person's patch covers all of them and stays small", () => {
  const camera = sunCamera(), man = person(THREE);
  man.position.set(-10, 1, 6);
  man.updateMatrixWorld(true);
  const box = patch(THREE, man, camera, 1024)!;
  const body = new THREE.Box3().setFromObject(man), corner = new THREE.Vector3();
  for (const x of [body.min.x, body.max.x]) for (const y of [body.min.y, body.max.y]) for (const z of [body.min.z, body.max.z]) {
    corner.set(x, y, z).project(camera);
    assert.equal(corner.x > box[0] && corner.x < box[2] && corner.y > box[1] && corner.y < box[3], true);
  }
  assert.equal(((box[2] - box[0]) * (box[3] - box[1])) / 4 < 0.01, true, "less than a hundredth of the drawing");
});

test("someone far outside the sun's drawing needs no patch", () => {
  const man = person(THREE);
  man.position.set(200, 0, 0);
  man.updateMatrixWorld(true);
  assert.equal(patch(THREE, man, sunCamera(), 1024), null);
});
