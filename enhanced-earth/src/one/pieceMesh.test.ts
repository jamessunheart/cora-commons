import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { mergePieceMeshes, meshList } from "./pieceMesh.js";

test("the loader keeps every mesh in a GLB scene", () => {
  const root = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1, 0.2), new THREE.MeshStandardMaterial({ color: "#8a5630" }));
  const crown = new THREE.Mesh(new THREE.BoxGeometry(1, 0.6, 1), new THREE.MeshStandardMaterial({ color: "#5f9a3a" }));
  crown.position.y = 0.8;
  root.add(trunk, crown);
  assert.equal(meshList(root).length, 2);
  const merged = mergePieceMeshes(THREE, root);
  assert.ok(merged);
  assert.equal(merged.meshCount, 2);
  const first = trunk.geometry.index ? trunk.geometry.toNonIndexed() : trunk.geometry;
  const second = crown.geometry.index ? crown.geometry.toNonIndexed() : crown.geometry;
  assert.equal(
    merged.geometry.attributes.position.count,
    first.attributes.position.count + second.attributes.position.count,
  );
  assert.equal(merged.geometry.groups.length, 2);
});
