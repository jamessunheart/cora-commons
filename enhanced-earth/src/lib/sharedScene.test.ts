import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { SHARED_SCENE_FLAG, VILLAGE_MODULE, VILLAGE_SCENE, sharedSceneOn } from "./sharedScene.ts";

test("the shared scene stays behind its flag and names Claude's files", () => {
  assert.equal(SHARED_SCENE_FLAG, "shared-scene");
  assert.equal(VILLAGE_MODULE, "/village.js");
  assert.equal(VILLAGE_SCENE, "/village.scene.json");
  assert.equal(sharedSceneOn({}), false);
  assert.equal(sharedSceneOn({ "shared-scene": true }), true);
  const shore = readFileSync("src/components/HostShore.tsx", "utf8");
  const app = readFileSync("src/components/EarthApp.tsx", "utf8");
  assert.equal(shore.includes("mountSharedScene"), true);
  assert.equal(readFileSync("src/lib/sharedScene.ts", "utf8").includes("/village.js"), true);
  assert.equal(readFileSync("src/lib/sharedScene.ts", "utf8").includes("/village.scene.json"), true);
  assert.equal(app.includes("sharedScene"), true);
  assert.equal(app.includes('params.get("shared-scene")'), true);
});

test("world stays a pointer until a public export is approved", () => {
  const readme = readFileSync("../world/README.md", "utf8");
  assert.equal(readme.includes("village.scene.json"), true);
  assert.equal(readme.includes("village.js"), true);
  assert.throws(() => readFileSync("../world/scene.json"));
  assert.throws(() => readFileSync("../world/geo/koh-phangan-coast.geojson"));
});
