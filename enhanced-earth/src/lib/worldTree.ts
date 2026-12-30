/** Draws the World Tree for the web shore. The rules and the shape live in mechanics/world-tree. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TREE_PLACE, TREE_SLOTS, treeShape, type Limb, type TreeItem, type TreeStage } from "../../mechanics/world-tree/index.ts";

const UP = new THREE.Vector3(0, 1, 0);
const LOOKS: Record<TreeStage, { color: number; glow: number; size: number }> = {
  bud: { color: 0xe67a9e, glow: 0.45, size: 1.35 },
  opening: { color: 0x59d1c2, glow: 0.5, size: 1.1 },
  leaf: { color: 0x4f9a55, glow: 0.16, size: 1 },
};

function limbGeometry(limb: Limb) {
  const from = new THREE.Vector3(...limb.from);
  const along = new THREE.Vector3(...limb.to).sub(from);
  const geometry = new THREE.CylinderGeometry(limb.r1, limb.r0, along.length(), limb.sides, 1, true);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.clone().normalize()));
  geometry.translate(from.x + along.x / 2, from.y + along.y / 2, from.z + along.z / 2);
  return geometry;
}

/** Folded leaves around one tip, four triangles each. open 0 is a closed bud, 1 is a full spray. */
function spray(leaves: number, length: number, width: number, open: number) {
  const positions: number[] = [];
  for (let i = 0; i < leaves; i += 1) {
    const a = (i / leaves) * Math.PI * 2;
    const lean = open * (1.0 + (i % 2) * 0.35);
    const at = (t: number, side: number, fold: number) => {
      const out = Math.sin(lean * t) * length * t + fold + 0.02;
      const y = Math.cos(lean * t) * length * t;
      return [Math.cos(a) * out - Math.sin(a) * side, y, Math.sin(a) * out + Math.cos(a) * side];
    };
    const base = at(0, 0, 0);
    const tip = at(1, 0, 0);
    const mid = at(0.5, 0, 0);
    const l = at(0.5, -width, width * (0.7 - open));
    const r = at(0.5, width, width * (0.7 - open));
    positions.push(...base, ...l, ...mid, ...base, ...mid, ...r, ...mid, ...l, ...tip, ...mid, ...tip, ...r);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function makeWorldTree() {
  const group = new THREE.Group();
  group.name = "world-tree";
  group.position.set(TREE_PLACE.x, 0, TREE_PLACE.z);
  const { limbs, tips } = treeShape();
  const wood = new THREE.Mesh(
    mergeGeometries(limbs.map(limbGeometry)),
    new THREE.MeshStandardMaterial({ color: 0xa8754a, emissive: 0x734d29, emissiveIntensity: 0.35, roughness: 0.9, flatShading: true }),
  );
  wood.castShadow = true;
  group.add(wood);
  const shapes: Record<TreeStage, THREE.BufferGeometry> = {
    bud: spray(4, 0.3, 0.085, 0.12),
    opening: spray(4, 0.42, 0.13, 0.62),
    leaf: spray(4, 0.6, 0.17, 1.15),
  };
  const sets = Object.fromEntries((Object.keys(LOOKS) as TreeStage[]).map((stage) => {
    const look = LOOKS[stage];
    const mesh = new THREE.InstancedMesh(
      shapes[stage],
      new THREE.MeshStandardMaterial({ color: look.color, emissive: look.color, emissiveIntensity: look.glow, roughness: 0.7, side: THREE.DoubleSide, flatShading: true }),
      TREE_SLOTS,
    );
    mesh.count = 0;
    mesh.frustumCulled = false;
    group.add(mesh);
    return [stage, mesh];
  })) as unknown as Record<TreeStage, THREE.InstancedMesh>;
  const top = new THREE.Object3D();
  top.position.y = 3.95;
  group.add(top);
  const dummy = new THREE.Object3D();

  /** chosen is the receipt being read about. It gently grows so people can find it. */
  function paint(items: readonly TreeItem[], time: number, chosen: string | null) {
    for (const mesh of Object.values(sets)) mesh.count = 0;
    for (const item of items) {
      const mesh = sets[item.stage];
      const tip = tips[item.slot];
      const mine = item.receipt_id === chosen;
      dummy.position.set(tip[0], tip[1], tip[2]);
      dummy.rotation.set(tip[2] * 0.25 + Math.sin(time * 1.3 + item.slot) * 0.08, item.slot * 1.7, -tip[0] * 0.25 + Math.cos(time * 1.1 + item.slot) * 0.08);
      dummy.scale.setScalar(LOOKS[item.stage].size * (mine ? 1.55 + Math.sin(time * 3) * 0.18 : 1));
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count, dummy.matrix);
      mesh.count += 1;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  const triangles = () => wood.geometry.index!.count / 3 + TREE_SLOTS * (shapes.leaf.getAttribute("position").count / 3);
  return { group, top, wood, paint, triangles };
}
