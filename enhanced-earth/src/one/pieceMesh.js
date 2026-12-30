// Merge every mesh in a loaded GLB so a piece is drawn whole.

/** @param {any} root */
export function meshList(root) {
  const meshes = [];
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    if (object.isMesh && object.geometry) meshes.push(object);
  });
  return meshes;
}

function copyAttr(T, geos, name, itemSize) {
  const total = geos.reduce((sum, geo) => sum + geo.attributes.position.count, 0);
  const array = new Float32Array(total * itemSize);
  let offset = 0;
  for (const geo of geos) {
    const attr = geo.attributes[name];
    for (let i = 0; i < geo.attributes.position.count; i += 1) {
      for (let k = 0; k < itemSize; k += 1) {
        array[(offset + i) * itemSize + k] = attr ? attr.getComponent(i, k) : name === "normal" && k === 1 ? 1 : 0;
      }
    }
    offset += geo.attributes.position.count;
  }
  return new T.Float32BufferAttribute(array, itemSize);
}

/** @param {any} T @param {any} root */
export function mergePieceMeshes(T, root) {
  const meshes = meshList(root);
  if (!meshes.length) return null;
  const geos = meshes.map((mesh) => {
    const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    return geo.index ? geo.toNonIndexed() : geo;
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", copyAttr(T, geos, "position", 3));
  geometry.setAttribute("normal", copyAttr(T, geos, "normal", 3));
  if (geos.some((geo) => geo.attributes.uv)) geometry.setAttribute("uv", copyAttr(T, geos, "uv", 2));
  if (geos.some((geo) => geo.attributes.color)) geometry.setAttribute("color", copyAttr(T, geos, "color", 3));
  const materials = [];
  let start = 0;
  geos.forEach((geo, index) => {
    const count = geo.attributes.position.count;
    geometry.addGroup(start, count, index);
    const source = meshes[index].material;
    materials.push(Array.isArray(source) ? source[0] : source);
    start += count;
  });
  geometry.computeBoundingBox();
  return { geometry, material: materials.length === 1 ? materials[0] : materials, meshCount: meshes.length };
}
