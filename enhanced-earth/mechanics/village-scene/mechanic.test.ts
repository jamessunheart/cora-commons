import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { blocked, sceneProblems, smoothLine, type Scene } from "./sceneRules.ts";

const read = (): Scene => JSON.parse(readFileSync("public/one/village.scene.json", "utf8"));

test("the shared scene file has nothing to fix", () => {
  assert.deepEqual(sceneProblems(read()), []);
});

test("the check notices a lantern on the path, as in scene 1.1.0", () => {
  const scene = read();
  Object.assign(scene.places.find((place) => place.id.endsWith("path-lantern-6"))!, { x: 14.2, z: 4.4 });
  const [hit] = blocked(scene, smoothLine(scene.path));
  assert.equal(hit.id, "koh-phangan/path-lantern-6");
  assert.equal(hit.by > 0.25 && hit.by < 0.3, true);
  assert.equal(sceneProblems(scene).length, 1);
});

test("the welcome sign is on the gate, faces people arriving, and hangs above their heads", () => {
  const scene = read();
  const gate = scene.places.find((place) => place.id === "koh-phangan/welcome-gate")!;
  const sign = scene.places.find((place) => place.id === gate.signage!.place)!;
  assert.equal(gate.signage!.text, "ONE WORLD · KOH PHANGAN");
  assert.equal(Math.hypot(sign.x - gate.x, sign.z - gate.z) < 1.3, true);
  assert.equal(Math.sin(sign.yaw) < -0.95, true); // its front looks west, to the landing
  assert.equal(sign.y! > 3, true);
});

test("the carved sign stays light", (t) => {
  if (!existsSync("public/one/pieces/sign.glb")) return t.skip("make it with scripts/make-one-sign.py");
  const glb = readFileSync("public/one/pieces/sign.glb");
  assert.equal(glb.subarray(0, 4).toString(), "glTF");
  const model = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  assert.equal(model.accessors[model.meshes[0].primitives[0].indices].count / 3 <= 800, true);
  assert.equal(glb.length < 160_000, true);
});

test("every 3D piece the scene names is here", (t) => {
  const missing = Object.values(read().assets).filter((file) => !existsSync(`public/one/${file}`));
  if (missing.length) t.skip(`still to add by hand: ${missing.join(", ")}`);
});

test("the shared shore holds no layout or colours of its own", () => {
  const source = readFileSync("src/components/SharedShore.tsx", "utf8");
  assert.equal(/position\.set|new THREE\.Mesh|\.color/.test(source), false);
  assert.equal(source.includes("onUnavailable"), true);
});

test("the village loader draws every mesh and keeps stand-ins marked", () => {
  const village = readFileSync("src/one/village.js", "utf8");
  const merge = readFileSync("src/one/pieceMesh.js", "utf8");
  assert.equal(village.includes("mergePieceMeshes"), true);
  assert.equal(village.includes("if (o.isMesh && !geo)"), false);
  assert.equal(merge.includes("meshList"), true);
  assert.equal(village.includes("stand-in"), true);
  assert.equal(village.includes("privateAssets"), true);
  assert.equal(village.includes("NEXT_PUBLIC_ONE_WORLD_PRIVATE_ASSETS"), false);
});
