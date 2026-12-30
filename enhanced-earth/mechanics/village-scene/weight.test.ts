import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as THREE from "three";
import { buildVillage } from "../../src/one/village.js";
import { weigh } from "../../src/one/weigh.js";

// Triangles in Claude's full pieces, so this holds when they replace the lighter stand-ins.
const FULL: Record<string, number> = { boat: 5000, boulders: 1800, gate: 4894, lodge: 7958, palm: 1500, sign: 410, stall: 4500, table: 7666, tree: 8000 };

class PieceLoader {
  async loadAsync(file: string) {
    const count = FULL[file.split("/").pop()!.replace(".glb", "")];
    const box = new THREE.BoxGeometry(1, 1, 1);
    box.setIndex(Array.from({ length: count * 3 }, (_, i) => i % 24));
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(box, new THREE.MeshStandardMaterial()));
    return { scene };
  }
}

const open = async (phone: boolean) => {
  // The village paints a few small pictures. Their content doesn't matter for counting.
  const answer = () => ({ data: [], addColorStop() {} });
  const pen: unknown = new Proxy({}, { get: () => answer, set: () => true });
  Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => pen }) } });
  try {
    return await buildVillage({ THREE, GLTFLoader: PieceLoader, renderer: null, phone, record: [], data: JSON.parse(readFileSync("public/one/village.scene.json", "utf8")) });
  } finally {
    Reflect.deleteProperty(globalThis, "document");
  }
};

const from = (view: { position: number[]; target: number[]; fov: number }, aspect: number) => {
  const camera = new THREE.PerspectiveCamera(view.fov, aspect, 0.1, 900);
  camera.position.set(view.position[0], view.position[1], view.position[2]);
  camera.lookAt(view.target[0], view.target[1], view.target[2]);
  return camera;
};

test("the first view on a phone stays inside the agreed weight", async () => {
  const village = await open(true);
  assert.deepEqual(village.missing, []);
  const now = weigh(THREE, village.group, from(village.cameras.arrival_phone, 390 / 844));
  assert.equal(now.triangles > 60_000, true, "the village should really be there");
  assert.equal(now.triangles <= 145_000, true, `${now.triangles} triangles, before the player's own figure`);
  assert.equal(now.draws <= 80, true, `${now.draws} draws`);
});

test("what stands behind the player is not drawn", async () => {
  const village = await open(true);
  const ahead = weigh(THREE, village.group, from(village.cameras.arrival_phone, 390 / 844));
  const seaward = weigh(THREE, village.group, from({ position: [-23.6, 3.4, 6.6], target: [-60, 2.9, 6.6], fov: 68 }, 390 / 844));
  assert.equal(seaward.triangles < ahead.triangles / 2, true, `${seaward.triangles} looking out to sea, ${ahead.triangles} looking in`);
});

test("the ground has no gaps where people walk", async () => {
  const village = await open(true);
  const ground = village.group.children.filter((o: { name: string }) => o.name === "ground");
  village.group.updateMatrixWorld(true);
  const down = new THREE.Vector3(0, -1, 0);
  for (let x = -28; x <= 38; x += 3.3) for (let z = -24; z <= 22; z += 3.1) {
    if (village.shoreDist(x, z) < -0.7) continue;
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 60, z), down).intersectObjects(ground)[0];
    assert.equal(Boolean(hit), true, `no ground at ${x}, ${z}`);
    assert.equal(Math.abs(hit.point.y - village.height(x, z)) < 0.25, true);
  }
});
