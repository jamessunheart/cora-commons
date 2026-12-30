// Lighter shadows for the shared village. By Claude, 30 Dec 2026. MIT.
// Trees, roofs and rocks stand still, so their shadow is drawn once and kept. Only people are drawn into it again each frame.
//   const s = stillShadows({ THREE, renderer, scene, sun, camera });   each frame, just before renderer.render: s.update(seconds);
//   s.redraw() asks for a fresh drawing of everything.   s.close() frees the memory.
// Anything whose userData.moves is a number is redrawn every frame. That number is how far, in metres, its parts reach from its chest.
// Everything else is checked twice a second. When it appears, leaves, or moves about 10 cm or more, the kept drawing is made again.
// The rules (sortCasters, standing, patch) need no graphics card, so another engine can use them too.

/** Which pieces throw a shadow, split into people who move and things that stand. @param {any} root */
export function sortCasters(root) {
  /** @type {{ figure: any, meshes: any[] }[]} */ const people = [];
  /** @type {any[]} */ const still = [];
  const visit = (/** @type {any} */ o, /** @type {any} */ who) => {
    if (!o.visible) return;
    if (!who && typeof o.userData.moves === "number") people.push(who = { figure: o, meshes: [] });
    if (o.isMesh && o.castShadow) (who ? who.meshes : still).push(o);
    for (const c of o.children) visit(c, who);
  };
  visit(root, null);
  return { people, still };
}

/** A short text that changes when a standing piece appears, leaves or moves. @param {any[]} still */
export const standing = (still) => still.map((o) => { const e = o.matrixWorld.elements; return [o.id, o.count ?? 1, ...[12, 13, 14].map((i) => Math.round(e[i] * 10))].join(","); }).join(";");

/** The part of the shadow drawing one person can touch, as [left, bottom, right, top] from -1 to 1, or null when outside it.
 * @param {any} T @param {any} figure @param {any} shadowCamera @param {number} size */
export function patch(T, figure, shadowCamera, size) {
  const e = figure.matrixWorld.elements, r = figure.userData.moves, p = new T.Vector3(e[12], e[13] + 0.9, e[14]).project(shadowCamera);
  const edge = 2 / size, w = (2 * r) / (shadowCamera.right - shadowCamera.left) + edge, h = (2 * r) / (shadowCamera.top - shadowCamera.bottom) + edge;
  const box = [Math.max(-1, p.x - w), Math.max(-1, p.y - h), Math.min(1, p.x + w), Math.min(1, p.y + h)];
  return box[0] < box[2] && box[1] < box[3] ? box : null;
}

/** @param {any} options */
export function stillShadows({ THREE: T, renderer: R, scene, sun, camera }) {
  const S = sun.shadow, MOST = 64;
  // Copies the kept drawing back over the places people stood, colour and depth together.
  const spots = new T.BufferGeometry(), corners = new T.BufferAttribute(new Float32Array(MOST * 18), 3); corners.setUsage(T.DynamicDrawUsage); spots.setAttribute("position", corners);
  const copy = new T.ShaderMaterial({ depthFunc: T.AlwaysDepth, blending: T.NoBlending, uniforms: { kept: { value: null } }, vertexShader: "varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: "#include <packing>\nuniform sampler2D kept;varying vec2 u;void main(){vec4 c=texture2D(kept,u);gl_FragColor=c;gl_FragDepth=clamp(unpackRGBAToDepth(c),0.,1.);}" });
  const wipe = new T.Mesh(spots, copy); wipe.frustumCulled = false; const wiper = new T.Scene(); wiper.add(wipe);
  // People are drawn from here without being moved out of the village.
  const stage = new T.Scene(), ink = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.BackSide }); stage.matrixWorldAutoUpdate = false; stage.overrideMaterial = ink;
  /** @type {any} */ let kept = null, /** @type {any} */ live = null, seen = "", checked = -1, stale = true, off = false;
  /** @type {number[][]} */ let last = [];

  const into = (/** @type {any} */ target, /** @type {() => void} */ draw) => { const was = R.getRenderTarget(), auto = R.autoClear; R.setRenderTarget(target); R.autoClear = false; draw(); R.autoClear = auto; R.setRenderTarget(was); };
  const cover = (/** @type {number[][]} */ boxes) => { const list = boxes.slice(0, MOST); list.forEach(([l, b, r, t], i) => corners.array.set([l, b, 0, r, b, 0, r, t, 0, l, b, 0, r, t, 0, l, t, 0], i * 18)); corners.needsUpdate = true; spots.setDrawRange(0, list.length * 6); copy.uniforms.kept.value = kept.texture; if (list.length) R.render(wiper, S.camera); };
  const usual = () => { off = true; S.autoUpdate = true; R.shadowMap.autoUpdate = true; if (kept) S.map = kept; };

  function drawStill(/** @type {any[]} */ people) {
    const cast = people.flatMap((p) => p.meshes); cast.forEach((m) => { m.castShadow = false; });
    if (kept) S.map = kept;
    S.autoUpdate = false; S.needsUpdate = true; R.shadowMap.needsUpdate = true; R.render(scene, camera);
    cast.forEach((m) => { m.castShadow = true; });
    kept = S.map;
    if (!kept || kept.depthTexture || kept.texture.type !== T.UnsignedByteType || R.shadowMap.type === T.VSMShadowMap) { usual(); return; } // a three.js that keeps shadows another way: leave them to it
    if (!live) { live = new T.WebGLRenderTarget(kept.width, kept.height, { minFilter: T.NearestFilter, magFilter: T.NearestFilter }); live.texture.name = "live shadows"; }
    into(live, () => cover([[-1, -1, 1, 1]])); last = []; S.map = live;
  }

  return {
    update(/** @type {number} */ t) {
      if (off || !R.shadowMap.enabled) return;
      scene.updateMatrixWorld();
      const { people, still } = sortCasters(scene);
      if (stale || t - checked > 0.5 || t < checked) { checked = t; const now = standing(still); if (stale || now !== seen) { seen = now; stale = false; drawStill(people); if (off) return; } }
      const here = people.map((p) => patch(T, p.figure, S.camera, kept.width)), near = people.filter((_, i) => here[i]), boxes = /** @type {number[][]} */ (here.filter(Boolean));
      if (near.length * 2 > MOST) { usual(); return; } // a crowd: go back to the ordinary way
      if (!boxes.length && !last.length) return;
      into(live, () => { cover(last.concat(boxes)); stage.children = near.flatMap((p) => p.meshes); if (stage.children.length) R.render(stage, S.camera); stage.children = []; });
      last = boxes;
    },
    redraw() { stale = true; },
    still: () => !off,
    close() { kept?.dispose(); live?.dispose(); spots.dispose(); copy.dispose(); ink.dispose(); S.map = null; },
  };
}
