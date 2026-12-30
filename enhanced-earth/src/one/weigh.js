// How heavy one view of the village is: the triangles and separate draws a camera asks for. By Claude, 30 Dec 2026. MIT.
// Shadows are a second pass over the pieces that cast them. three.js leaves them out of its own count, so they are listed apart here.

/** @param {any} T @param {any} group @param {any} camera @returns {{ triangles: number, draws: number, shadow: number }} */
export function weigh(T, group, camera) {
  camera.updateMatrixWorld();
  group.updateMatrixWorld(true);
  const view = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const total = { triangles: 0, draws: 0, shadow: 0 };
  group.traverse((o) => {
    if (!o.isMesh && !o.isSprite) return;
    const g = o.geometry, n = ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
    if (o.castShadow) total.shadow += n;
    if (o.frustumCulled && !(o.isSprite ? view.intersectsSprite(o) : view.intersectsObject(o))) return;
    total.triangles += n;
    total.draws += 1;
  });
  return total;
}
