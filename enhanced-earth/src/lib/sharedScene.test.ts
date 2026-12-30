import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { SHARED_SCENE_FLAG, VILLAGE_LOADER, VILLAGE_SCENE, sharedSceneOn } from "./sharedScene.ts";

test("the shared scene stays behind its flag and names Claude's files", () => {
  assert.equal(SHARED_SCENE_FLAG, "shared-scene");
  assert.equal(VILLAGE_SCENE, "/one/village.scene.json");
  assert.equal(VILLAGE_LOADER, "src/one/village.js");
  assert.equal(sharedSceneOn({}), false);
  assert.equal(sharedSceneOn({ "shared-scene": true }), true);
  const shore = readFileSync("src/components/HostShore.tsx", "utf8");
  const shared = readFileSync("src/components/SharedShore.tsx", "utf8");
  const app = readFileSync("src/components/EarthApp.tsx", "utf8");
  const loader = readFileSync("src/lib/sharedScene.ts", "utf8");
  const village = readFileSync("src/one/village.js", "utf8");
  const windowFile = readFileSync("src/one/window.js", "utf8");
  assert.equal(shore.includes("mountSharedScene"), true);
  assert.equal(shared.includes("openVillage"), true);
  assert.equal(loader.includes("openVillage"), true);
  assert.equal(loader.includes("buildVillage") || windowFile.includes("buildVillage"), true);
  assert.equal(village.includes("export async function buildVillage"), true);
  assert.equal(village.includes("mergePieceMeshes"), true);
  assert.equal(loader.includes("mount(host, scene, shot)"), false);
  assert.equal(app.includes("sharedScene"), true);
  assert.equal(app.includes('params.get("shared-scene")'), true);
  assert.equal(app.includes("SharedShore"), true);
});

test("world stays a pointer until a public export is approved", () => {
  const readme = readFileSync("../world/README.md", "utf8");
  assert.equal(readme.includes("village.scene.json"), true);
  assert.equal(readme.includes("village.js"), true);
  assert.throws(() => readFileSync("../world/scene.json"));
  assert.throws(() => readFileSync("../world/geo/koh-phangan-coast.geojson"));
});
