import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";
import { PRIVATE_ASSET_ROUTE, STAND_IN_ASSETS, isPrivateAssetFile } from "./sceneAssets.ts";
import { privateSceneAssetsDir } from "./sceneAssets.server.ts";

test("the private original-asset directory stays empty by default", () => {
  assert.equal(privateSceneAssetsDir({}), "");
  assert.equal(privateSceneAssetsDir({ ONE_WORLD_PRIVATE_ASSETS: "  " }), "");
  assert.equal(PRIVATE_ASSET_ROUTE, "/api/one-world-assets");
  assert.equal(isPrivateAssetFile("gate.glb"), true);
  assert.equal(isPrivateAssetFile("../secret.glb"), false);
});

test("client code never sees the private asset source, signed URLs, or credentials", () => {
  const shore = readFileSync("src/components/SharedShore.tsx", "utf8");
  const clientAssets = readFileSync("src/lib/sceneAssets.ts", "utf8");
  const village = readFileSync("src/one/village.js", "utf8");
  for (const source of [shore, clientAssets, village]) {
    assert.equal(source.includes("NEXT_PUBLIC_ONE_WORLD_PRIVATE_ASSETS"), false);
    assert.equal(source.includes("ONE_WORLD_PRIVATE_ASSETS"), false);
    assert.equal(source.includes("signedUrl"), false);
  }
  assert.equal(shore.includes("PRIVATE_ASSET_ROUTE"), true);
  assert.equal(shore.includes("sceneAssets.server"), false);
});

test("every stand-in is marked, and Claude's original GLBs are not in the tree", () => {
  const assets = readFileSync("ASSETS.md", "utf8");
  const readme = readFileSync("public/one/pieces/README.md", "utf8");
  assert.equal(assets.includes("stand-in"), true);
  assert.equal(readme.includes("stand-in"), true);
  assert.equal(assets.includes("ONE_WORLD_PRIVATE_ASSETS"), true);
  assert.equal(assets.includes("NEXT_PUBLIC_ONE_WORLD_PRIVATE_ASSETS"), false);
  for (const name of ["gate.glb", "stall.glb", "boulders.glb", "palm.glb", "lodge.glb", "tree.glb", "boat.glb", "table.glb"]) {
    assert.equal(assets.includes(name), true);
    assert.equal(statSync(`public/one/pieces/${name}`).size < 500_000, true, name);
  }
  assert.equal(STAND_IN_ASSETS.length, 8);
  const tracked = execFileSync("git", ["ls-files", "public/one/pieces", "ASSETS.md"], { encoding: "utf8" });
  assert.equal(tracked.includes("one-world-gate.glb"), false);
  assert.equal(tracked.includes("one-world-tree-trunk.glb"), false);
});
