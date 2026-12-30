import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import { litPathLine } from "./litPath.ts";
import { ARRIVAL_PALMS, GATE_YAW, SHORE_ASSETS, SHORE_BUDGET, SHORE_CAMERAS, onBeach, shoreLandmarks, toShore } from "./shoreRules.ts";

test("the shore kit has the reusable Koh Phangan assets", () => {
  const files = readdirSync("public/koh").filter((name) => name.endsWith(".glb"));
  assert.equal(files.length, SHORE_ASSETS.length);
  for (const name of SHORE_ASSETS) {
    const bytes = statSync(`public/koh/${name}.glb`).size;
    assert.equal(bytes > 500 && bytes < 40000, true, name);
    const raw = readFileSync(`public/koh/${name}.glb`);
    assert.equal(raw.includes(Buffer.from("KHR_draco_mesh_compression")), true, name);
  }
});

test("the fire, lit path, table, and quiet seat sit on the walkable beach", () => {
  const land = shoreLandmarks();
  assert.equal(onBeach(land.fire.x, land.fire.z), true);
  assert.equal(onBeach(land.table.x, land.table.z), true);
  assert.equal(land.fire.x < land.table.x, true);
  for (const part of land.path.filter((item) => item.kind === "path")) {
    assert.equal(onBeach(part.x, part.z), true);
  }
  const quiet = land.quiet.filter((part) => part.kind === "bench" || part.kind === "lantern");
  assert.equal(quiet.length, 2);
  for (const seat of quiet) {
    assert.equal(seat.x > land.table.x, true);
    assert.equal(onBeach(seat.x, seat.z), true);
  }
});

test("fixed screenshot cameras and mobile budgets are named", () => {
  assert.equal(SHORE_CAMERAS.desktop.width, 1280);
  assert.equal(SHORE_CAMERAS.phone.width, 390);
  assert.equal(SHORE_CAMERAS.phone.fov > SHORE_CAMERAS.desktop.fov, true);
  assert.equal(SHORE_CAMERAS.phone.fov >= 80, true);
  assert.equal(SHORE_CAMERAS.phone.position[1] >= 1.5, true);
  assert.equal(SHORE_CAMERAS.phone.position[1] <= 1.75, true);
  assert.equal(SHORE_CAMERAS.desktop.position[0], -18.8);
  assert.equal(SHORE_CAMERAS.desktop.position[1], 1.38);
  assert.equal(SHORE_CAMERAS.desktop.fov, 46);
  assert.equal(SHORE_CAMERAS.desktop.position[2], 5.8);
  assert.equal(SHORE_CAMERAS.desktop.target[0], 6.4);
  assert.equal(SHORE_BUDGET.mobileFirstLoadMs, 3000);
  assert.equal(SHORE_BUDGET.maxTextureSize <= 256, true);
});

test("the portrait camera stands outside the fire ring", () => {
  const land = shoreLandmarks();
  const phone = SHORE_CAMERAS.phone;
  const dist = Math.hypot(phone.position[0] - land.fire.x, phone.position[2] - land.fire.z);
  assert.equal(phone.position[0] < land.fire.x - 2, true);
  assert.equal(phone.position[2] > land.fire.z + 2, true);
  assert.equal(dist > 2.4, true);
  assert.equal(phone.target[0] > land.fire.x, true);
  assert.equal(phone.target[0] < land.table.x, true);
  assert.equal(phone.target[2] < phone.position[2], true);
});

test("the shore stays lazy and the fixed cameras are wired", () => {
  const app = readFileSync("src/components/EarthApp.tsx", "utf8");
  const shore = readFileSync("src/components/HostShore.tsx", "utf8");
  assert.equal(app.includes('dynamic(() => import("@/components/HostShore")'), true);
  assert.equal(app.includes('dynamic(() => import("@/components/GlobeCanvas")'), true);
  assert.equal(readFileSync("src/components/AppBoot.tsx", "utf8").includes('import("@/components/GlobeCanvas")'), true);
  assert.equal(readFileSync("src/components/GlobeCanvas.tsx", "utf8").includes("loadExtras"), true);
  assert.equal(app.includes('params.get("shore") === "1"'), true);
  assert.equal(shore.includes("SHORE_CAMERAS[shot]"), true);
  assert.equal(shore.includes("viewW / viewH < 1"), true);
  assert.equal(shore.includes("/draco/"), true);
  assert.equal(shore.includes("ACESFilmicToneMapping"), true);
  assert.equal(shore.includes("Builders resting"), true);
  assert.equal(shore.includes("distance <= 25"), true);
  assert.equal(shore.includes("distance >= 52"), true);
  assert.equal(shore.includes(".slice(0, 3)"), true);
  assert.equal(shore.includes('shot === "phone"'), true);
  assert.equal(readFileSync("src/components/GlobeCanvas.tsx", "utf8").includes("/textures/earth_day.webp"), true);
  assert.equal(statSync("public/textures/earth_day.webp").size < 80000, true);
  assert.equal(statSync("public/textures/globe_poster.webp").size < 30000, true);
});

test("every shore piece keeps to the triangle budget", () => {
  for (const name of SHORE_ASSETS) {
    const raw = readFileSync(`public/koh/${name}.glb`);
    const gltf = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)).toString("utf8"));
    let triangles = 0;
    for (const mesh of gltf.meshes) for (const part of mesh.primitives) triangles += gltf.accessors[part.indices].count / 3;
    assert.equal(triangles > 0 && triangles <= SHORE_BUDGET.maxAssetTriangles, true, `${name}: ${triangles}`);
  }
});

test("the arrival palms stand on the beach and off the lit path, the fire, and the gate", () => {
  const land = shoreLandmarks();
  const line = litPathLine().map((point) => toShore(point.lat, point.lng));
  for (const palm of ARRIVAL_PALMS) {
    assert.equal(onBeach(palm.x, palm.z), true);
    for (const stone of line) assert.equal(Math.hypot(stone.x - palm.x, stone.z - palm.z) > 2, true);
    for (const spot of [land.fire, land.welcome]) assert.equal(Math.hypot(spot.x - palm.x, spot.z - palm.z) > 3, true);
  }
});

test("the welcome gate faces people coming from the fire", () => {
  const land = shoreLandmarks();
  const dx = land.fire.x - land.welcome.x;
  const dz = land.fire.z - land.welcome.z;
  const facing = Math.abs(Math.sin(GATE_YAW) * dx + Math.cos(GATE_YAW) * dz) / Math.hypot(dx, dz);
  assert.equal(facing > 0.5, true);
});
