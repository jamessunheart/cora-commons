// One World: draws the shared village from village.scene.json. By Claude, 30 Dec 2026. MIT.
// Every web version uses this same file, so they look the same. Pass in your own three.js (r152 or newer) and GLTFLoader.
//   const v = await buildVillage({ THREE, GLTFLoader, renderer, base: "/one/", phone: false, record: [] });
//   scene.add(v.group); scene.background = v.sky; scene.fog = v.fog; each frame: v.update(seconds);
// v.height(x,z) gives the ground. v.walk(from,dx,dz) moves someone and stops at solid things and deep water. v.cameras holds the agreed camera spots.
import { mergePieceMeshes } from "./pieceMesh.js";
import { trunkAt, trunkSpots } from "./trunks.js";

const STAND_IN = new Set(["world-tree", "lodge", "shared-table", "longtail-boat", "gate", "stall", "boulders", "palm"]);

/** @param {any} T @param {string} text */
function standInLabel(T, text) {
  const canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext("2d"); ctx.fillStyle = "rgba(8,7,12,0.78)"; ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = "#f7f1e6"; ctx.font = "28px sans-serif"; ctx.textAlign = "center"; ctx.fillText(text, 128, 42);
  const sprite = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(canvas), depthTest: false }));
  sprite.scale.set(2.4, 0.6, 1); sprite.name = "stand-in-label"; return sprite;
}

/** @param {any} options @returns {Promise<any>} */
export async function buildVillage({ THREE: T, GLTFLoader, renderer, base = "./", phone = false, record = null, data = null, privateAssets = "", debug = false }) {
  const S = data || await (await fetch(base + "village.scene.json")).json();
  if (!record) { try { const r = await fetch(base + "record.json"); record = r.ok ? await r.json() : []; } catch { record = []; } } // checked and waiting work, shown on the World Tree
  const C = (k) => new T.Color(S.colors[k]), G = new T.Group(), V = (x, y, z) => new T.Vector3(x, y, z);
  const rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  if (renderer) { renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; }

  // ---- Ground. The shoreline is a smooth curve through the listed points.
  const curve = new T.CatmullRomCurve3(S.shoreline.map(([x, z]) => V(x, 0, z))), line = curve.getSpacedPoints(110).map((p) => [p.x, p.z]);
  const poly = [...line, [-44, -90], [90, -90], [90, 40], [44, 40]];
  const segDist = (x, z, L) => { let b = 1e9; for (let i = 0; i < L.length - 1; i++) { const [ax, az] = L[i], [bx, bz] = L[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); b = Math.min(b, Math.hypot(x - ax - t * dx, z - az - t * dz)); } return b; };
  const inside = (x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
  const shoreDist = (x, z) => segDist(x, z, line) * (inside(x, z) ? 1 : -1);
  const wave = (x, z) => Math.sin(x * 0.31 + z * 0.17) * 0.5 + Math.sin(x * 0.13 - z * 0.29 + 1.7) * 0.5;
  function heightAt(x, z, d = shoreDist(x, z)) {
    if (d < 0) return Math.max(d * -S.beach.seabed, -3.2);
    let h = S.beach.plateau * (1 - Math.exp((-d * S.beach.slope) / S.beach.plateau)) + wave(x, z) * 0.12 * step(3, 9, d);
    const back = segDist(x, z, S.hills.ridge), k = step(34, 4, back) * step(S.hills.start, S.hills.start + 20, d);
    return h + S.hills.height * k * (0.82 + 0.18 * wave(x * 1.7, z * 1.7));
  }
  // A height table makes later lookups quick.
  const X0 = -62, X1 = 92, Z0 = -78, Z1 = 58, NX = phone ? 120 : 170, NZ = phone ? 106 : 150;
  const warp = (t, a, b, c) => { const u = t * 2 - 1, k = 0.38, w = k * u + (1 - k) * u * u * u; return w < 0 ? c + (c - a) * w : c + (b - c) * w; };
  const gx = Array.from({ length: NX + 1 }, (_, i) => warp(i / NX, X0, X1, 3)), gz = Array.from({ length: NZ + 1 }, (_, i) => warp(i / NZ, Z0, Z1, 3));
  const H = new Float32Array((NX + 1) * (NZ + 1)), D = new Float32Array(H.length);
  for (let j = 0, k = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++, k++) { D[k] = shoreDist(gx[i], gz[j]); H[k] = heightAt(gx[i], gz[j], D[k]); }
  const find = (A, v) => { let lo = 0, hi = A.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (A[m] <= v) lo = m; else hi = m - 1; } return lo; };
  const look = (F, x, z) => { const i = find(gx, x), j = find(gz, z), u = clamp((x - gx[i]) / (gx[i + 1] - gx[i]), 0, 1), v = clamp((z - gz[j]) / (gz[j + 1] - gz[j]), 0, 1), n = NX + 1; return mix(mix(F[j * n + i], F[j * n + i + 1], u), mix(F[(j + 1) * n + i], F[(j + 1) * n + i + 1], u), v); };
  const height = (x, z) => look(H, x, z);

  const grid = () => { const p = [], ix = []; for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) p.push(gx[i], 0, gz[j]); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; };
  // Splits a grid into blocks that share one set of points, so blocks behind the player are skipped. keep(corners) drops squares nobody can ever see.
  const blocks = (g, mat, keep, name, ox = 4, oz = 3) => {
    const lists = Array.from({ length: ox * oz }, () => []), pos = g.attributes.position, out = [];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; if (keep(D[a], D[a + 1], D[b], D[b + 1])) lists[Math.floor((j * oz) / NZ) * ox + Math.floor((i * ox) / NX)].push(a, b, a + 1, a + 1, b, b + 1); }
    for (const ix of lists) { if (!ix.length) continue; const part = new T.BufferGeometry(), box = new T.Box3(); for (const k in g.attributes) part.setAttribute(k, g.attributes[k]); part.setIndex(ix); for (const k of ix) box.expandByPoint(V(pos.getX(k), pos.getY(k), pos.getZ(k))); part.boundingBox = box; part.boundingSphere = box.getBoundingSphere(new T.Sphere()); const m = new T.Mesh(part, mat); m.name = name; G.add(m); out.push(m); }
    return out;
  };
  const NOISE = "float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}float fbm(vec2 p){return vn(p)*.5+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.2;}\n";
  const paths = [S.path, S.path_green].map((L) => new T.CatmullRomCurve3(L.map(([x, z]) => V(x, 0, z))).getSpacedPoints(60).map((p) => [p.x, p.z]));
  const land = grid(), lp = land.attributes.position, green = new Float32Array(H.length), trail = new Float32Array(H.length);
  const clear = S.places.filter((p) => ["fire-circle", "gate", "shared-table"].includes(p.asset));
  for (let k = 0; k < H.length; k++) { const x = lp.getX(k), z = lp.getZ(k); lp.setY(k, H[k]); const t = Math.min(segDist(x, z, paths[0]), segDist(x, z, paths[1])); trail[k] = 1 - step(0.7, 2, t); green[k] = step(2.6, 6.4, D[k] + wave(x * 1.6, z * 1.6) * 1.5) * (1 - Math.max(...clear.map((p) => 1 - step(3, 5.6, Math.hypot(p.x - x, p.z - z))), 0) * 0.92); }
  land.setAttribute("aG", new T.BufferAttribute(green, 1)); land.setAttribute("aT", new T.BufferAttribute(trail, 1)); land.computeVertexNormals();
  const landMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96 });
  landMat.onBeforeCompile = (q) => {
    Object.assign(q.uniforms, { sA: { value: C("sand") }, sW: { value: C("sand_wet") }, gA: { value: C("grass") }, gB: { value: C("grass_light") } });
    q.vertexShader = "attribute float aG;attribute float aT;varying float vG;varying float vT;varying vec3 vW;\n" + q.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvG=aG;vT=aT;vW=(modelMatrix*vec4(position,1.)).xyz;");
    q.fragmentShader = "varying float vG;varying float vT;varying vec3 vW;uniform vec3 sA,sW,gA,gB;\n" + NOISE + q.fragmentShader.replace("#include <color_fragment>", `{vec2 p=vW.xz;float a=fbm(p*.45),b=fbm(p*2.3),c=vn(p*17.);vec3 s=sA*(.9+.2*a)*(.95+.09*c);s*=1.-.05*smoothstep(.3,.9,sin((p.y+p.x*.4+a*4.)*4.5)*.5+.5);s=mix(s,sW,1.-smoothstep(.02,.24,vW.y+(b-.5)*.08));vec3 g=mix(gA,gB,smoothstep(.3,.75,a))*(.78+.44*b)*(.9+.2*c);float k=smoothstep(.36,.62,vG*(1.-vT*.8)+(b-.5)*.42);diffuseColor.rgb=mix(s,g,k);}`);
  };
  blocks(land, landMat, (...d) => Math.max(...d) > -14, "ground").forEach((m) => { m.receiveShadow = true; }); // further out the sea hides the sand

  // ---- Sea: clear at the edge, deeper blue-green further out, with moving foam.
  const sg = grid(); sg.setAttribute("aD", new T.BufferAttribute(D.map((v) => -v), 1));
  const sun = V(...S.light.sun).normalize(), time = { value: 0 }, fogC = new T.Color(S.light.fog);
  const seaMat = new T.ShaderMaterial({
    transparent: true, uniforms: { t: time, sh: { value: C("shallow") }, dp: { value: C("deep") }, fo: { value: C("foam") }, sd: { value: sun }, sc: { value: new T.Color(S.light.sun_color) }, fc: { value: fogC }, fr: { value: new T.Vector2(S.light.fog_near, S.light.fog_far) }, sk: { value: new T.Color(S.light.sky_low) } },
    vertexShader: "attribute float aD;varying float d;varying vec3 w;void main(){d=aD;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: NOISE + `varying float d;varying vec3 w;uniform float t;uniform vec3 sh,dp,fo,sd,sc,fc,sk;uniform vec2 fr;
void main(){vec2 p=w.xz;float n=fbm(p*.5+vec2(t*.05,-t*.04)),m=fbm(p*1.7-vec2(t*.09,t*.03));if(d<-1.6)discard;
vec3 c=mix(sh,dp,smoothstep(1.,24.,d+(n-.5)*5.));float ca=pow(1.-abs(vn(p*1.25+vec2(t*.22,m*1.5))*2.-1.),5.)*(1.-smoothstep(3.,16.,d));c+=vec3(.75,1.,.85)*ca*.17;
vec3 v=normalize(cameraPosition-w),nn=normalize(vec3((m-.5)*.5,1.,(n-.5)*.5));float fz=pow(1.-max(dot(v,nn),0.),3.);c=mix(c,sk,fz*.42);c+=sc*pow(max(dot(reflect(-sd,nn),v),0.),90.)*.9;
float s=d+.25*sin(t*.7+p.x*.35)+(m-.5)*1.1,f=smoothstep(.5,.2,abs(s-.3))*.95;f=max(f,smoothstep(.35,.12,abs(s-1.75+.3*sin(t*.5)))*.5*smoothstep(.35,.7,n+.2));
float a=smoothstep(-.35,1.2,s)*mix(.72,.97,smoothstep(.5,9.,d));c=mix(c,fo,clamp(f,0.,1.));a=max(a,f*.95);float g=smoothstep(fr.x,fr.y,length(cameraPosition-w));gl_FragColor=vec4(mix(c,fc,g),a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  blocks(sg, seaMat, (...d) => Math.min(...d) < 1.6, "sea").forEach((m) => { m.position.y = 0.05; m.renderOrder = 1; }); // the shader draws no sea further inland than this
  const far = new T.Mesh(new T.RingGeometry(60, 420, 48, 1), new T.MeshBasicMaterial({ color: C("deep") })); far.rotation.x = -Math.PI / 2; far.position.y = -0.6; G.add(far);

  // ---- Light
  const key = new T.DirectionalLight(S.light.sun_color, S.light.sun_power); key.position.copy(sun).multiplyScalar(70).add(V(3, 0, 0)); key.target.position.set(3, 0, 0); key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -36, right: 36, top: 34, bottom: -30, near: 5, far: 150 }); key.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.06;
  G.add(key, key.target, new T.HemisphereLight(S.light.fill_sky, S.light.fill_ground, S.light.fill_power));
  const skyTex = (() => { const c = document.createElement("canvas"); c.width = 4; c.height = 256; const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, S.light.sky_top); g.addColorStop(0.36, S.light.sky_mid); g.addColorStop(0.5, S.light.sky_low); g.addColorStop(1, S.light.fog); x.fillStyle = g; x.fillRect(0, 0, 4, 256); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; })();
  const dome = new T.Mesh(new T.SphereGeometry(400, 24, 16), new T.MeshBasicMaterial({ map: skyTex, side: T.BackSide, fog: false, depthWrite: false, toneMapped: false })); dome.renderOrder = -5; dome.name = "sky"; G.add(dome);

  // ---- Leaves: small picture cards on a soft ball, copied many times.
  const card = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"), r = rng(11); for (let i = 0; i < 34; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * 82, l = 46 + r() * 30, w = 15 + r() * 8, g = 165 + r() * 90; x.save(); x.translate(128 + Math.cos(a) * q, 128 + Math.sin(a) * q); x.rotate(a + (r() - 0.5) * 1.6); const f = x.createLinearGradient(0, -w, 0, w); f.addColorStop(0, `rgb(${g},${g},${g})`); f.addColorStop(1, `rgb(${g * 0.68},${g * 0.7},${g * 0.66})`); x.fillStyle = f; x.beginPath(); x.moveTo(-l * 0.4, 0); x.quadraticCurveTo(0, -w, l * 0.6, 0); x.quadraticCurveTo(0, w, -l * 0.4, 0); x.fill(); x.restore(); } const d = x.getImageData(0, 0, 256, 256); for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3] < 9) d.data[i] = d.data[i + 1] = d.data[i + 2] = 175; x.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; })();
  const leafBall = (n, size) => { const p = [], nn = [], uv = [], col = [], ix = [], r = rng(5); for (let i = 0; i < n; i++) { const h = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, q = Math.sqrt(1 - h * h), d = V(q * Math.cos(a), h, q * Math.sin(a)), c = d.clone().multiplyScalar(0.72 + r() * 0.26), e = V(r() - 0.5, r() - 0.5, r() - 0.5).cross(d).normalize(), f = V().crossVectors(d, e).normalize().applyAxisAngle(e, (r() - 0.5) * 0.9), s = size * (0.85 + r() * 0.4); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v]) => { const o = c.clone().addScaledVector(e, (u * s) / 2).addScaledVector(f, (v * s) / 2), m = o.clone().normalize(); p.push(o.x, o.y, o.z); nn.push(m.x, m.y * 0.9 + 0.25, m.z); uv.push((u + 1) / 2, (v + 1) / 2); const k = 0.5 + 0.75 * clamp((o.y + 1) / 1.8, 0, 1); col.push(k, k, k * 0.92); }); const b = i * 4; ix.push(b, b + 1, b + 2, b, b + 2, b + 3); } const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(nn, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new T.Float32BufferAttribute(col, 3)); g.setIndex(ix); return g; };
  const leafMat = new T.MeshStandardMaterial({ map: card, vertexColors: true, alphaTest: 0.45, side: T.DoubleSide, roughness: 0.85 });
  leafMat.onBeforeCompile = (q) => { q.uniforms.wT = time; q.vertexShader = "uniform float wT;\n" + q.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\n{float o=instanceMatrix[3].x*.7+instanceMatrix[3].z*.5;transformed+=vec3(sin(wT*1.1+o+position.y*2.),0.,cos(wT*.9+o))*.025*(position.y+1.);}\n#endif"); q.fragmentShader = q.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal=normalize(vNormal);"); };
  const M4 = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler();
  const many = (geo, mat, L, shadow = true) => { const m = new T.InstancedMesh(geo, mat, L.length); L.forEach((o, i) => { M4.compose(V(o.x, o.y, o.z), Q.setFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0)), V(o.sx, o.sy ?? o.sx, o.sz ?? o.sx)); m.setMatrixAt(i, M4); if (o.c) m.setColorAt(i, o.c); }); m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; G.add(m); return m; };
  // The same, in slices around the village centre, so the slices behind the player are skipped.
  const around = (n, geo, mat, L, shadow = true) => { const parts = Array.from({ length: n }, () => []); for (const o of L) parts[Math.floor(((Math.atan2(o.z, o.x - 3) / 6.2832 + 1) % 1) * n) % n].push(o); return parts.filter((p) => p.length).map((p) => { const m = many(geo, mat, p, shadow); if (m.computeBoundingSphere) { m.computeBoundingSphere(); m.boundingSphere.radius += 0.3; m.frustumCulled = true; } return m; }); };
  const L1 = C("leaf"), L2 = C("leaf_light"), tint = (r, k = 0) => L1.clone().lerp(L2, clamp(k + r * 0.75, 0, 1)).multiplyScalar(0.85 + r * 0.35);
  const balls = [], far2 = [], trunks = [], r1 = rng(21), wood = C("wood");
  S.plants.jungle.forEach(([x, z, s, y]) => { const h = height(x, z), t = 3.1 * s, near = Math.hypot(x - 3, z) < 26; trunks.push({ x, y: h + t / 2 - 0.3, z, sx: 0.24 * s, sy: t + 0.6, ry: y, c: wood.clone().multiplyScalar(0.65 + r1() * 0.3) }); const c = r1(), P = near ? 5 : 3; for (let i = 0; i < P; i++) { const a = y + (i * 6.283) / Math.max(1, P - 1), q = i ? 1.35 * s : 0; (near ? balls : far2).push({ x: x + Math.cos(a) * q, y: h + t + (i ? r1() * 0.8 : 1.1) * s, z: z + Math.sin(a) * q, sx: (i ? 1.35 : 1.7) * s * (0.9 + r1() * 0.3) * (near ? 1 : 1.25), ry: r1() * 6, c: tint(c * 0.6 + r1() * 0.4) }); } });
  S.plants.bush.forEach(([x, z, s, y], i) => { const h = height(x, z); for (let k = 0; k < 2; k++) balls.push({ x: x + Math.cos(y + k * 2) * 0.5 * s, y: h + 0.34 * s, z: z + Math.sin(y + k * 2) * 0.5 * s, sx: (0.75 - k * 0.15) * s, ry: y + k, c: tint(((i * 7) % 10) / 10, 0.1) }); });
  many(new T.CylinderGeometry(0.62, 1, 1, 7, 1, true), new T.MeshStandardMaterial({ roughness: 0.95 }), trunks).name = "trunks";
  // Hills beyond the village read as one mass of trees.
  const rh = rng(77), hill = []; for (let i = 0; hill.length < (phone ? 230 : 420) && i < 6000; i++) { const x = -56 + rh() * 146, z = -76 + rh() * 78, h = height(x, z); if (h < 3.2) continue; const s = 2.1 + rh() * 1.5; hill.push({ x, y: h + s * 0.35, z, sx: s, sy: s * 0.85, ry: rh() * 6, c: tint(rh() * 0.7).multiplyScalar(0.92) }); }
  around(8, leafBall(phone ? 16 : 24, 1.05), leafMat, far2.concat(hill), false).forEach((m) => { m.name = "leaves"; });

  // ---- The World Tree's crown. Golden lights are checked work, hanging lanterns are work still waiting for someone's check.
  const wt = S.places.find((p) => p.asset === "world-tree"), wy = height(wt.x, wt.z), rt = rng(9), crown = [];
  for (let i = 0; i < 26; i++) { const a = i * 2.39996, k = Math.sqrt((i + 0.5) / 26), R = 4.7 * k; crown.push({ x: wt.x + Math.cos(a) * R, y: wy + 9.6 - 3 * k * k + rt() * 0.8, z: wt.z + Math.sin(a) * R, sx: 1.75 + rt() * 0.55, ry: rt() * 6, c: tint(rt() * 0.6 + (1 - k) * 0.4, 0.05) }); }
  around(6, leafBall(phone ? 34 : 54, 0.78), leafMat, balls.concat(crown)).forEach((m) => { m.name = "leaves"; });
  const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 1, 32, 32, 31); g.addColorStop(0, "rgba(255,240,200,1)"); g.addColorStop(0.25, "rgba(255,205,120,.6)"); g.addColorStop(1, "rgba(255,170,70,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; })();
  const glowMat = new T.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }), halos = [], glow = (x, y, z, s) => { halos.push({ x, y, z, sx: s }); }; // lantern glows, drawn together below
  const flare = (x, y, z, s) => { const o = new T.Sprite(glowMat); o.position.set(x, y, z); o.scale.setScalar(s); G.add(o); return o; };
  { const o = flare(sun.x * 300, 34, sun.z * 300, 190); o.renderOrder = -4; }
  const lampGeo = new T.SphereGeometry(1, 10, 8), lampMat = new T.MeshStandardMaterial({ color: C("lantern"), emissive: C("lantern"), emissiveIntensity: 1.5, roughness: 0.7 }), dark = new T.MeshStandardMaterial({ color: "#5a3a22", roughness: 0.9 });
  const lamps = [], cords = [], posts = [], done = record.filter((x) => x.s === "passed"), wait = record.filter((x) => x.s !== "passed"), marks = [];
  done.forEach((x, i) => { const c = crown[(i * 5 + 3) % crown.length], d = V(c.x - wt.x, 1.2, c.z - wt.z).normalize(), p = V(c.x, c.y, c.z).addScaledVector(d, c.sx * 0.95); lamps.push({ x: p.x, y: p.y, z: p.z, sx: 0.16 }); glow(p.x, p.y, p.z, 1.9); marks.push({ ...x, at: p }); });
  wait.forEach((x, i) => { const a = 0.5 + i * 2.39996, R = 3.1 + (i % 3) * 0.55, l = 1 + (i % 3) * 0.45, y = wy + 5.9 - l, p = V(wt.x + Math.cos(a) * R, y, wt.z + Math.sin(a) * R); lamps.push({ x: p.x, y, z: p.z, sx: 0.2, sy: 0.27 }); cords.push({ x: p.x, y: y + l / 2 + 0.2, z: p.z, sx: 0.014, sy: l }); glow(p.x, y, p.z, 1.1); marks.push({ ...x, at: p }); });

  // ---- Paths, lights on posts, benches, fire
  const stone = new T.MeshStandardMaterial({ color: C("stone"), roughness: 0.95, flatShading: true }), slab = new T.CylinderGeometry(0.9, 1, 1, 7), slabs = [], rs = rng(33);
  slab.setIndex(Array.from(slab.index.array).slice(0, 63)); // no underside: it lies on the ground
  paths.forEach((L) => { for (let i = 0; i < L.length; i++) for (let k = -1; k <= 1; k++) { const [x, z] = L[i], [a, b] = L[Math.min(i + 1, L.length - 1)], dx = a - x || 0.01, dz = b - z, q = Math.hypot(dx, dz) || 1, o = k * 0.62 + (rs() - 0.5) * 0.25, X = x + (-dz / q) * o + (rs() - 0.5) * 0.2, Z = z + (dx / q) * o + (rs() - 0.5) * 0.2; if (rs() < 0.12) continue; slabs.push({ x: X, y: height(X, Z) + 0.02, z: Z, sx: 0.24 + rs() * 0.13, sy: 0.1, sz: 0.2 + rs() * 0.1, ry: rs() * 3, c: new T.Color().setScalar(0.85 + rs() * 0.35) }); } });
  S.plants.pebble.forEach(([x, z, s, y]) => slabs.push({ x, y: height(x, z) + s * 0.1, z, sx: s, sy: s * 0.7, sz: s * 0.8, ry: y }));
  const box = new T.BoxGeometry(1, 1, 1), cyl = new T.CylinderGeometry(1, 1, 1, 8), beams = [], logs = [], solids = trunks.filter((o) => height(o.x, o.z) < 5).map((o) => [o.x, o.z, o.sx]); // you walk round trees too
  for (const p of S.places) {
    const y = height(p.x, p.z); if (p.solid && p.asset !== "builder") solids.push([p.x, p.z, p.solid]); /* builders are people: crowd.js keeps you out of them, and their spot is open while they are away */
    if (p.asset === "ground-lantern") { beams.push({ x: p.x, y: y + 0.24, z: p.z, sx: 0.2, sy: 0.5 }, { x: p.x, y: y + 0.82, z: p.z, sx: 0.36, sy: 0.07 }); lamps.push({ x: p.x, y: y + 0.62, z: p.z, sx: 0.13, sy: 0.17 }); glow(p.x, y + 0.62, p.z, 1.5); }
    if (p.asset === "lantern-pole") { posts.push({ x: p.x, y: y + 1.7, z: p.z, sx: 0.075, sy: 3.4, rz: 0.03 }); }
    if (p.asset === "log-bench") { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); beams.push({ x: p.x, y: y + 0.46, z: p.z, sx: 2.1, sy: 0.16, sz: 0.52, ry: p.yaw }); for (const k of [-0.75, 0.75]) logs.push({ x: p.x + c * k, y: y + 0.18, z: p.z - s * k, sx: 0.2, sy: 0.5, ry: p.yaw, rx: Math.PI / 2 }); }
    if (p.asset === "fire-circle") { for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283; slabs.push({ x: p.x + Math.cos(a) * 0.95, y: y + 0.13, z: p.z + Math.sin(a) * 0.95, sx: 0.24 + rs() * 0.07, sy: 0.32, sz: 0.2, ry: -a + 1.57, rx: 0.1 }); } for (let i = 0; i < 6; i++) { const a = i * 1.047; logs.push({ x: p.x + Math.cos(a) * 0.24, y: y + 0.36, z: p.z + Math.sin(a) * 0.24, sx: 0.075, sy: 0.95, rz: Math.cos(a) * 0.55, rx: -Math.sin(a) * 0.55 }); } }
  }
  const poles = S.places.filter((p) => p.asset === "lantern-pole"); for (let i = 0; i < poles.length - 1; i++) { const a = poles[i], b = poles[i + 1], ya = height(a.x, a.z) + 3.25, yb = height(b.x, b.z) + 3.25; let o = null; for (let k = 0; k <= 8; k++) { const t = k / 8, q = V(mix(a.x, b.x, t), mix(ya, yb, t) - Math.sin(t * Math.PI) * 0.75, mix(a.z, b.z, t)); if (o) { const d = V().subVectors(q, o), l = d.length(), c = V().copy(o).addScaledVector(d, 0.5), e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); cords.push({ x: c.x, y: c.y, z: c.z, sx: 0.014, sy: l, rx: e.x, ry: e.y, rz: e.z }); } if (k % 2 && k) { lamps.push({ x: q.x, y: q.y - 0.32, z: q.z, sx: 0.15, sy: 0.24 }); glow(q.x, q.y - 0.32, q.z, 0.9); } o = q; } }
  many(slab, stone, slabs); many(box, dark, beams); many(cyl, new T.MeshStandardMaterial({ color: "#7a4f2c", roughness: 0.9 }), logs); many(cyl, new T.MeshStandardMaterial({ color: "#b0894a", roughness: 0.8 }), posts); if (cords.length) many(cyl, dark, cords, false); if (lamps.length) many(lampGeo, lampMat, lamps, false);
  if (halos.length) { const m = many(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { map: { value: glowTex } }, vertexShader: "varying vec2 u;void main(){u=uv;vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*length(instanceMatrix[0].xyz);gl_Position=projectionMatrix*p;}", fragmentShader: "uniform sampler2D map;varying vec2 u;void main(){gl_FragColor=texture2D(map,u);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }), halos, false); m.receiveShadow = false; m.name = "glows"; }
  const fp = S.places.find((p) => p.asset === "fire-circle"), fy = height(fp.x, fp.z), flames = [], flameMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { t: time }, vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: NOISE + "varying vec2 u;uniform float t;void main(){vec2 p=u-vec2(.5,0.);float n=fbm(vec2(p.x*5.,p.y*4.-t*2.2));float w=(1.-p.y)*.42+.02;float f=smoothstep(w,w*.25,abs(p.x+(n-.5)*.35*p.y))*smoothstep(1.,.35,p.y+n*.35);gl_FragColor=vec4(mix(vec3(1.,.28,.05),vec3(1.,.82,.36),f*(1.-p.y)),f*.95);}" });
  for (let i = 0; i < 3; i++) { const m = new T.Mesh(new T.PlaneGeometry(1.15, 1.5), flameMat); m.position.set(fp.x, fy + 0.85, fp.z); m.rotation.y = i * 1.047; G.add(m); flames.push(m); }
  const fireL = new T.PointLight(S.colors.flame, 14, 11, 1.8); fireL.position.set(fp.x, fy + 1, fp.z); G.add(fireL); const fireG = flare(fp.x, fy + 0.8, fp.z, 4.2);

  // ---- Grass and fern tufts
  const blade = (() => { const p = [], n = [], col = [], r = rng(3); for (let i = 0; i < 9; i++) { const a = i * 2.4, x = Math.cos(a) * 0.12 * (i / 9 + 0.3), z = Math.sin(a) * 0.12 * (i / 9 + 0.3), h = 0.3 + r() * 0.28, l = 0.22; const c = Math.cos(a + 1.57) * 0.03, s = Math.sin(a + 1.57) * 0.03; p.push(x - c, 0, z - s, x + c, 0, z + s, x + Math.cos(a) * l, h, z + Math.sin(a) * l); for (let k = 0; k < 3; k++) { n.push(0, 1, 0); const v = k === 2 ? 1.15 : 0.55; col.push(v, v, v * 0.8); } } const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(n, 3)); g.setAttribute("color", new T.Float32BufferAttribute(col, 3)); return g; })();
  const tufts = [], rg = rng(8); S.plants.grass.forEach(([x, z, s]) => { for (let k = 0; k < (phone ? 4 : 7); k++) { const a = rg() * 6.283, q = rg() * 1.5, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; if (look(green, X, Z) * (1 - look(trail, X, Z)) < 0.45) continue; tufts.push({ x: X, y: height(X, Z) - 0.02, z: Z, sx: s * (0.7 + rg() * 0.6), ry: rg() * 6, c: tint(0.5 + rg() * 0.5, 0.2) }); } });
  many(blade, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.9 }), tufts, false);
  const frond = (() => { const p = [], n = [], col = [], ix = []; for (let i = 0; i < 9; i++) { const a = i * 0.698, w = 0.17; for (let k = 0; k <= 4; k++) { const u = k / 4, R = u * 1, y = 0.75 * u - 0.72 * u * u + 0.05, ww = w * Math.sin(Math.min(1, u * 1.1 + 0.12) * 3.05); for (const s of [-1, 1]) { p.push(Math.cos(a) * R - Math.sin(a) * ww * s, y - Math.abs(ww) * 0.15, Math.sin(a) * R + Math.cos(a) * ww * s); n.push(Math.cos(a) * 0.3, 0.95, Math.sin(a) * 0.3); const v = 0.6 + 0.5 * u; col.push(v, v, v * 0.85); } if (k) { const b = (i * 5 + k) * 2; ix.push(b - 2, b - 1, b, b, b - 1, b + 1); } } } const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(n, 3)); g.setAttribute("color", new T.Float32BufferAttribute(col, 3)); g.setIndex(ix); return g; })();
  many(frond, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.8 }), S.plants.fern.map(([x, z, s, y], i) => ({ x, y: height(x, z), z, sx: s * 1.05, ry: y, c: tint(((i * 3) % 10) / 14) })));

  // ---- The shared 3D pieces. Draw every mesh in the GLB. Originals load only from the access-controlled server route.
  const loader = new GLTFLoader(), named = {}, missing = [], standIns = [];
  const privateBase = String(privateAssets || "").replace(/\/$/, "");
  const paint = (mat) => { const list = Array.isArray(mat) ? mat : [mat]; for (const item of list) { if (!item) continue; item.metalness = 0; item.roughness = 0.9; item.side = T.DoubleSide; if (item.map) item.map.anisotropy = 4; } return mat; };
  await Promise.all(Object.entries(S.assets).map(async ([k, file]) => {
    let g = null, standIn = false;
    if (privateBase && STAND_IN.has(k)) {
      try { g = await loader.loadAsync(privateBase + "/" + file.split("/").pop()); } catch { g = null; }
    }
    if (!g) { try { g = await loader.loadAsync(base + file); standIn = STAND_IN.has(k); } catch (e) { missing.push(k); return; } }
    const piece = mergePieceMeshes(T, g.scene); if (!piece) { missing.push(k); return; }
    const geo = piece.geometry, mat = paint(piece.material);
    geo.computeBoundingBox(); const b = geo.boundingBox; geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    const put = (x, y, z, s, yaw, id) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = yaw; m.castShadow = m.receiveShadow = true; m.name = id; G.add(m); if (debug && standIn) { const tag = standInLabel(T, "stand-in"); tag.position.set(x, y + Math.max(1.2, (b.max.y - b.min.y) * s + 0.4), z); G.add(tag); } return m; };
    if (standIn) standIns.push(k);
    if (k === "palm") { const hgt = b.max.y - b.min.y; around(4, geo, mat, S.plants.palm.map(([x, z, s, y]) => ({ x, y: height(x, z) - 0.1, z, sx: (6.4 * s) / hgt, ry: y }))).forEach((m) => { m.name = "palms"; }); for (const [low, high] of [[0.15, 0.85], [0.85, 1.6]]) solids.push(...trunkSpots(trunkAt(geo.attributes.position.array, geo.index && geo.index.array, (low * hgt) / 6.4, (high * hgt) / 6.4), S.plants.palm.map(([x, z, s, y]) => ({ x, z, s: (6.4 * s) / hgt, yaw: y })))); /* it leans, so two round parts */ if (debug && standIn) { const tag = standInLabel(T, "stand-in palm"); const [x, z] = S.plants.palm[0]; tag.position.set(x, height(x, z) + 6.8, z); G.add(tag); } return; }
    if (k === "world-tree") { const list = Array.isArray(mat) ? mat : [mat]; for (const item of list) if (item && item.color) item.color.setRGB(1.5, 1.12, 0.8); }
    for (const p of S.places.filter((q) => q.asset === k)) named[p.id] = put(p.x, p.y ?? height(p.x, p.z) - (k === "boulders" ? 0.5 : k === "world-tree" ? 0.25 : 0.06), p.z, p.scale, p.yaw, p.id);
  }));

  return {
    group: G, sun: key, data: S, height, shoreDist: (x, z) => look(D, x, z), fog: new T.Fog(fogC, S.light.fog_near, S.light.fog_far), sky: fogC, cameras: S.cameras, named, missing, standIns, marks, record,
    walk(p, dx, dz, own) { let x = p.x + dx, z = p.z + dz; for (const [a, b, r] of solids) { if (own && a === own.x && b === own.z) continue; const q = Math.hypot(x - a, z - b), R = r + 0.35; if (q < R && q > 1e-4) { x = a + ((x - a) / q) * R; z = b + ((z - b) / q) * R; } } if (look(D, x, z) < -0.7 || height(x, z) > 3 || x < -30 || x > 40 || z > 24) return p; return { x, z }; },
    update(t) { time.value = t; const f = 0.85 + Math.sin(t * 11) * 0.08 + Math.sin(t * 23) * 0.07; fireL.intensity = 14 * f; fireG.scale.setScalar(4 * f); for (const k of ["longtail-1", "longtail-2"]) { const b = named["koh-phangan/" + k]; if (b) { b.position.y = 0.1 + Math.sin(t * 0.9 + b.position.x) * 0.04; b.rotation.z = Math.sin(t * 0.7 + b.position.z) * 0.02; } } },
  };
}
