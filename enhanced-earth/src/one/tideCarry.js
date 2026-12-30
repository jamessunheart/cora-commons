// Tide Line props for the shared village. Rules stay in mechanics/tide-line.
// Coordinates are the mechanic's own, carried into this scene without moving any place in village.scene.json.
import { TIDE_BIN } from "../../mechanics/tide-line/index.ts";

export function mountTide(THREE, village, tideNow, tideDo, shot) {
  const group = new THREE.Group();
  group.visible = false;
  village.group.add(group);
  const matte = (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8, flatShading: true });
  const bottle = new THREE.Group();
  const bottleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.4, 8), matte(0x5fb6e8));
  const bottleCap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.07, 8), matte(0xff6b5e));
  bottleBody.rotation.z = bottleCap.rotation.z = Math.PI / 2;
  bottleBody.position.y = bottleCap.position.y = 0.12;
  bottleCap.position.x = -0.24;
  bottle.add(bottleBody, bottleCap);
  const bag = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), matte(0xffffff));
  bag.scale.y = 0.6;
  const glass = new THREE.Group();
  for (let i = 0; i < 4; i += 1) {
    const shard = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3 - i * 0.04, 3), matte(0x3fa86b));
    shard.position.set(Math.cos(i * 1.7) * 0.13, 0.1, Math.sin(i * 1.7) * 0.13);
    shard.rotation.set((i - 1.5) * 0.4, 0, i % 2 ? 0.5 : -0.5);
    glass.add(shard);
  }
  const tideFlag = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 6), matte(0xeddbb3));
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.02), matte(0xff8c2e));
  pole.position.y = 0.55;
  cloth.position.set(0.22, 0.95, 0);
  tideFlag.add(pole, cloth);
  const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.27, 0.72, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0x1f8f86, roughness: 0.8, flatShading: true, side: THREE.DoubleSide }));
  const meshes = new Map();
  const start = tideNow.current.state.items;
  for (const item of start) {
    const mesh = item.id === "bottle" ? bottle : item.id === "bag" ? bag : glass;
    const y = village.height(item.x, item.z);
    mesh.position.set(item.x, y + (item.id === "bag" ? 0.12 : 0.02), item.z);
    meshes.set(item.id, mesh);
    if (item.id === "glass") tideFlag.position.set(item.x + 0.35, village.height(item.x + 0.35, item.z), item.z);
  }
  bin.position.set(TIDE_BIN.x, village.height(TIDE_BIN.x, TIDE_BIN.z) + 0.36, TIDE_BIN.z);
  group.add(bottle, bag, glass, tideFlag, bin);
  let leftAt = 0;
  const before = village.update;
  village.update = (time) => {
    before(time);
    const { on, state, at } = tideNow.current;
    group.visible = on && !shot;
    if (!on || shot) return;
    if (state.stage !== "left") leftAt = 0;
    else if (!leftAt) leftAt = time;
    const drift = leftAt ? Math.min(1, (time - leftAt) / 8) : 0;
    for (const item of state.items) {
      const mesh = meshes.get(item.id);
      if (!mesh) continue;
      mesh.visible = item.state === "there" || item.state === "flagged" || (item.state === "gone" && drift < 1);
      mesh.position.z = item.z - drift * 6;
    }
    tideFlag.visible = state.items.some((item) => item.state === "flagged");
    if (at) tideDo.current({ type: "move", x: at.x, z: at.z });
  };
  return () => {
    village.update = before;
    group.removeFromParent();
  };
}
