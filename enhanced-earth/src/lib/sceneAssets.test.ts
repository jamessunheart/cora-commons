import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";
import { STAND_IN_ASSETS, privateSceneAssetsUrl } from "./sceneAssets.ts";

test("the private original-asset URL stays empty by default", () => {
  assert.equal(privateSceneAssetsUrl({}), "");
  assert.equal(privateSceneAssetsUrl({ NEXT_PUBLIC_ONE_WORLD_PRIVATE_ASSETS: "  " }), "");
});

test("every stand-in is marked, and Claude's original GLBs are not in the tree", () => {
  const assets = readFileSync("ASSETS.md", "utf8");
  const readme = readFileSync("public/one/pieces/README.md", "utf8");
  assert.equal(assets.includes("stand-in"), true);
  assert.equal(readme.includes("stand-in"), true);
  for (const name of ["gate.glb", "stall.glb", "boulders.glb", "palm.glb", "lodge.glb", "tree.glb", "boat.glb", "table.glb"]) {
    assert.equal(assets.includes(name), true);
    assert.equal(statSync(`public/one/pieces/${name}`).size < 500_000, true, name);
  }
  assert.equal(STAND_IN_ASSETS.length, 8);
  const tracked = execFileSync("git", ["ls-files", "public/one/pieces", "ASSETS.md"], { encoding: "utf8" });
  assert.equal(tracked.includes("one-world-gate.glb"), false);
  assert.equal(tracked.includes("one-world-tree-trunk.glb"), false);
});
