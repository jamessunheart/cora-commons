"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { TREE_PLACE, treeCount, treeItems, type TreeStage } from "../../mechanics/world-tree/index.ts";
import { SHARED_RECORD } from "@/lib/sharedRecord";
import { makeWorldTree } from "@/lib/worldTree";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { setShoreAmbience } from "@/lib/ambient";
import { LIT_PATH_SENTENCE, litPathLine } from "@/lib/litPath";
import { SHORE_HUTS, SHORE_PALMS, stepShore } from "@/lib/shoreWalk";
import { TIDE_ACTION, TIDE_BIN, newTide, tideLine as tideText, tideStep, type TideEvent } from "@/lib/mechanics";
import { SHORE_ASSETS, SHORE_CAMERAS, onBeach, shoreLandmarks, toShore } from "@/lib/shoreRules";
import { mountSharedScene } from "@/lib/sharedScene";

type ShoreJoy = { id: string; lat: number; lng: number; glow: number; label: string };
type ShoreParcel = { id: string; lat: number; lng: number; sustainability: number };
type ShoreBuilder = { id: string; name: string; lat: number; lng: number; stage: string };
type ShoreStructure = { id: string; builderId: string; lat: number; lng: number; lit: boolean; label: string };
type ShoreBuild = { name: string; sustainability: number };
type LabelSpot = { id: string; text: string; object: THREE.Object3D; lift: number };

const ASSET_FOR: Record<string, string> = {
  lantern: "lantern",
  crystal: "crystal",
  bench: "bench",
  flower: "flower",
};
const TREE_ITEMS = treeItems(SHARED_RECORD.events);
const TREE_WORDS: Record<TreeStage, string> = { bud: "Bud", opening: "Opening", leaf: "Leaf" };
const BUILDING = new Set(["claimed", "scaffold", "review"]);
const SUN_DIR = new THREE.Vector3(0.78, 0.24, -0.48).normalize();

function shoreSpot(lat: number, lng: number, fallback: { x: number; z: number }) {
  const spot = toShore(lat, lng);
  if (onBeach(spot.x, spot.z)) return spot;
  return fallback;
}

function shoreline(x: number) {
  return -6.3 + Math.sin(x * 0.17) * 1.35 + Math.sin(x * 0.41) * 0.35;
}

function stripGeometry(x0: number, x1: number, zAt: (x: number) => number, depth: number, y: number, segments: number) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const x = x0 + (x1 - x0) * t;
    const z = zAt(x);
    positions.push(x, y, z, x, y, z + depth);
    uvs.push(t, 0, t, 1);
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function hillGeometry(spots: [number, number, number, number, number][]) {
  const parts = spots.map(([x, z, sx, sy, sz], index) => {
    const geometry = new THREE.SphereGeometry(1, 10, 7);
    geometry.scale(sx, sy, sz);
    const pos = geometry.getAttribute("position");
    const colors: number[] = [];
    for (let i = 0; i < pos.count; i += 1) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const bump = 1 + Math.sin(px * 2.4 + index * 1.7) * 0.12 + Math.cos(pz * 3.1 + index) * 0.08;
      const ridge = Math.max(py, -0.08) * bump;
      pos.setXYZ(i, px * bump, ridge, pz * bump);
      const canopy = 0.18 + Math.max(ridge, 0) * 0.08 + (Math.sin(px * 5.0 + index) * 0.5 + 0.5) * 0.08;
      colors.push(0.10 + canopy * 0.12, 0.38 + canopy * 0.7, 0.14 + canopy * 0.18);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.translate(x, sy * 0.22, z);
    geometry.computeVertexNormals();
    return geometry;
  });
  return mergeGeometries(parts, false) ?? parts[0];
}

function makeFigure(tint: number) {
  const group = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.78 });
  const glow = new THREE.MeshStandardMaterial({ color: 0x7ee0d2, emissive: 0x1f8f86, emissiveIntensity: 0.85, roughness: 0.4 });
  const torsoGeo = new THREE.CylinderGeometry(0.13, 0.16, 0.42, 7);
  torsoGeo.translate(0, 0.98, 0);
  const headGeo = new THREE.SphereGeometry(0.145, 8, 8);
  headGeo.translate(0, 1.34, 0);
  const paint = (geo: THREE.BufferGeometry, color: THREE.Color) => {
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < geo.attributes.position.count; i += 1) {
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  };
  paint(torsoGeo, new THREE.Color(tint));
  paint(headGeo, new THREE.Color(0xc48a68));
  const bodyGeo = mergeGeometries([torsoGeo, headGeo]);
  const body = new THREE.Mesh(bodyGeo ?? torsoGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76 }));
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 6, 10), glow);
  band.rotation.x = Math.PI / 2;
  band.position.y = 1.18;
  const limbs: Record<string, THREE.Mesh> = {};
  for (const [name, x, y] of [["ArmL", -0.22, 0.98], ["ArmR", 0.22, 0.98], ["LegL", -0.08, 0.4], ["LegR", 0.08, 0.4]] as const) {
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, name.startsWith("Leg") ? 0.62 : 0.42, 6), cloth);
    limb.name = name;
    limb.position.set(x, y, 0);
    limbs[name] = limb;
    group.add(limb);
  }
  group.add(body, band);
  group.userData.limbs = limbs;
  return group;
}

export function HostShore({
  worldTree,
  joyMoments,
  parcels,
  builders,
  structures,
  builds,
  soundOn,
  tideLine,
  sharedScene,
  shot,
  frameFire = false,
  onClose,
}: {
  worldTree: boolean;
  joyMoments: ShoreJoy[];
  parcels: ShoreParcel[];
  builders: ShoreBuilder[];
  structures: ShoreStructure[];
  builds: ShoreBuild[];
  soundOn: boolean;
  tideLine: boolean;
  sharedScene: boolean;
  shot: "desktop" | "phone" | null;
  frameFire?: boolean;
  onClose: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  // The World Tree, by Claude. null means nobody is visiting it, a number is the item being read.
  const [treeAt, setTreeAt] = useState<number | null>(null);
  const treeNow = useRef({ on: worldTree, at: treeAt });
  treeNow.current = { on: worldTree, at: treeAt };
  const keys = useRef({ x: 0, z: 0 });
  const live = useRef({ joyMoments, parcels, builders, structures, builds });
  live.current = { joyMoments, parcels, builders, structures, builds };
  const [ready, setReady] = useState(false);
  const [tide, setTide] = useState(newTide);
  const tideNow = useRef({ on: tideLine, state: tide });
  tideNow.current.on = tideLine;
  const frameFireRef = useRef(frameFire);
  frameFireRef.current = frameFire;
  const tideDo = useRef((event: TideEvent) => {
    const next = tideStep(tideNow.current.state, event);
    if (next === tideNow.current.state) return;
    tideNow.current.state = next;
    setTide(next);
  });

  useEffect(() => {
    const root = hostRef.current;
    if (!root) return;
    let cancelled = false;
    let stopShore = () => {};
    const startShore = () => {
    const mobile = window.matchMedia("(max-width: 720px)").matches || shot === "phone";
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xe8c39a, 42, 130);
    const preset = shot ? SHORE_CAMERAS[shot] : null;
    const camera = new THREE.PerspectiveCamera(preset?.fov ?? (mobile ? 68 : 46), 1, 0.1, 220);
    const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.25 : 1.6));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = !mobile;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.info.autoReset = false;
    root.appendChild(renderer.domElement);

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(160, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uSun: { value: SUN_DIR.clone() } },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uSun;
          varying vec3 vDir;
          void main() {
            float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
            vec3 horizon = vec3(0.92, 0.52, 0.26);
            vec3 mid = vec3(0.78, 0.62, 0.58);
            vec3 zenith = vec3(0.32, 0.36, 0.62);
            vec3 color = mix(horizon, mid, smoothstep(0.50, 0.64, h));
            color = mix(color, zenith, smoothstep(0.62, 0.96, h));
            float sunDot = max(dot(normalize(vDir), normalize(uSun)), 0.0);
            color += vec3(1.0, 0.72, 0.36) * pow(sunDot, 28.0) * 0.28;
            color = mix(color / 12.92, pow((color + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), color));
            gl_FragColor = vec4(color, 1.0);
          }
        `,
      }),
    );
    scene.add(sky);
    const glowCanvas = document.createElement("canvas");
    glowCanvas.width = 128;
    glowCanvas.height = 128;
    const glowCtx = glowCanvas.getContext("2d");
    if (glowCtx) {
      const glow = glowCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
      glow.addColorStop(0, "rgba(255, 236, 190, 1)");
      glow.addColorStop(0.18, "rgba(255, 196, 110, 0.85)");
      glow.addColorStop(0.48, "rgba(255, 150, 70, 0.28)");
      glow.addColorStop(1, "rgba(255, 140, 60, 0)");
      glowCtx.fillStyle = glow;
      glowCtx.fillRect(0, 0, 128, 128);
    }
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(glowCanvas),
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }));
    sunSprite.scale.set(14, 14, 1);
    sunSprite.position.copy(SUN_DIR).multiplyScalar(92);
    scene.add(sunSprite);

    const hemi = new THREE.HemisphereLight(0xffe2b8, 0x4d7a62, 0.92);
    const sun = new THREE.DirectionalLight(0xffd19a, 1.85);
    sun.position.copy(SUN_DIR).multiplyScalar(36);
    sun.castShadow = !mobile;
    sun.shadow.mapSize.set(mobile ? 512 : 1024, mobile ? 512 : 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 70;
    sun.shadow.camera.left = -28;
    sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -18;
    sun.shadow.bias = -0.0008;
    scene.add(hemi, sun);

    const sandMat = new THREE.ShaderMaterial({
      uniforms: {
        uSun: { value: SUN_DIR.clone() },
      },
      vertexShader: `
        varying vec3 vWorld;
        varying vec3 vNormal;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform vec3 uSun;
        varying vec3 vWorld;
        varying vec3 vNormal;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
        }
        void main() {
          float n = noise(vWorld.xz * 0.38) * 0.46 + noise(vWorld.xz * 1.6) * 0.28 + noise(vWorld.xz * 5.2) * 0.16 + noise(vWorld.xz * 16.0) * 0.1;
          float grain = noise(vWorld.xz * 26.0);
          float ripple = noise(vWorld.xz * 3.4 + vec2(2.0, 0.0));
          vec3 pale = vec3(0.94, 0.84, 0.60);
          vec3 warm = vec3(0.74, 0.56, 0.34);
          vec3 cool = vec3(0.84, 0.72, 0.50);
          vec3 wet = vec3(0.36, 0.27, 0.18);
          float shore = -6.3 + sin(vWorld.x * 0.17) * 1.35 + sin(vWorld.x * 0.41) * 0.35;
          float wetness = 1.0 - smoothstep(shore + 0.05, shore + 2.4, vWorld.z);
          vec3 color = mix(pale, warm, smoothstep(0.22, 0.8, n));
          color = mix(color, cool, grain * 0.28);
          color *= 0.88 + grain * 0.16 + ripple * 0.08;
          color = mix(color, wet, wetness * 0.92);
          float foamLine = 1.0 - smoothstep(0.0, 0.34, abs(vWorld.z - shore));
          color = mix(color, vec3(0.97, 0.95, 0.90), foamLine * 0.72);
          float hx = noise(vWorld.xz * 0.9 + vec2(0.14, 0.0)) - noise(vWorld.xz * 0.9);
          float hz = noise(vWorld.xz * 0.9 + vec2(0.0, 0.14)) - noise(vWorld.xz * 0.9);
          vec3 bumped = normalize(vec3(-hx * 2.2, 1.0, -hz * 2.2));
          float light = 0.46 + 0.54 * max(dot(bumped, normalize(uSun)), 0.0);
          float haze = smoothstep(18.0, 52.0, length(cameraPosition - vWorld));
          color = mix(color * light, vec3(0.86, 0.72, 0.55), haze * 0.24);
          color = mix(color / 12.92, pow((color + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), color));
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });
    const sand = new THREE.Mesh(stripGeometry(-42, 42, shoreline, 28, 0, 72), sandMat);
    sand.receiveShadow = true;
    scene.add(sand);

    const waterMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSun: { value: SUN_DIR.clone() },
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorld;
        varying vec3 vNormal;
        void main() {
          vec3 pos = position;
          float wave = sin(pos.x * 0.7 + uTime * 1.35) * 0.07 + sin(pos.z * 1.05 + uTime * 1.05) * 0.045 + sin((pos.x + pos.z) * 1.6 - uTime * 1.6) * 0.025;
          float dx = cos(pos.x * 0.7 + uTime * 1.35) * 0.7 * 0.07 + cos((pos.x + pos.z) * 1.6 - uTime * 1.6) * 1.6 * 0.025;
          float dz = cos(pos.z * 1.05 + uTime * 1.05) * 1.05 * 0.045 + cos((pos.x + pos.z) * 1.6 - uTime * 1.6) * 1.6 * 0.025;
          pos.y += wave;
          vNormal = normalize(vec3(-dx, 1.0, -dz));
          vec4 world = modelMatrix * vec4(pos, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSun;
        varying vec3 vWorld;
        varying vec3 vNormal;
        void main() {
          float shore = -6.3 + sin(vWorld.x * 0.17) * 1.35 + sin(vWorld.x * 0.41) * 0.35;
          float depth = clamp((shore - vWorld.z) / 22.0, 0.0, 1.0);
          vec3 shallow = vec3(0.22, 0.78, 0.70);
          vec3 mid = vec3(0.05, 0.48, 0.54);
          vec3 deep = vec3(0.015, 0.18, 0.32);
          vec3 color = mix(shallow, mid, smoothstep(0.0, 0.35, depth));
          color = mix(color, deep, smoothstep(0.3, 1.0, depth));
          float ripple = sin(vWorld.x * 2.8 + uTime * 1.7) * cos(vWorld.z * 2.2 - uTime * 1.25);
          float ripple2 = sin(vWorld.x * 5.1 - uTime * 1.1) * cos(vWorld.z * 4.4 + uTime * 0.8);
          vec3 normal = normalize(vNormal + vec3(ripple * 0.16 + ripple2 * 0.06, 0.0, ripple * 0.1));
          vec3 viewDir = normalize(cameraPosition - vWorld);
          float spec = pow(max(dot(reflect(-normalize(uSun), normal), viewDir), 0.0), 64.0);
          float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.6);
          color += vec3(1.0, 0.92, 0.72) * spec * 0.95;
          color = mix(color, vec3(0.55, 0.78, 0.82), fresnel * 0.12);
          float haze = smoothstep(20.0, 62.0, length(cameraPosition - vWorld));
          color = mix(color, vec3(0.62, 0.74, 0.76), haze * 0.42);
          color = mix(color / 12.92, pow((color + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), color));
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });
    const water = new THREE.Mesh(stripGeometry(-56, 56, (x) => shoreline(x) - 28, 28.6, -0.06, 80), waterMat);
    scene.add(water);

    const foam = new THREE.Mesh(
      stripGeometry(-40, 40, (x) => shoreline(x) - 0.22, 0.72, 0.04, 96),
      new THREE.MeshBasicMaterial({ color: 0xfffdf8, transparent: true, opacity: 0.94, depthWrite: false }),
    );
    scene.add(foam);

    const hillMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, flatShading: true, vertexColors: true });
    const hillDark = new THREE.MeshStandardMaterial({ color: 0xd7efe0, roughness: 0.96, flatShading: true, vertexColors: true });
    const ridge = new THREE.Mesh(hillGeometry([
      [-18, -56, 14, 9.4, 8.0], [-2, -60, 16, 10.8, 8.8], [14, -58, 15, 10.0, 8.4], [28, -52, 12, 8.6, 7.4],
      [32, -38, 8.4, 6.2, 5.8], [36, -30, 6.2, 4.4, 4.4],
    ]), hillMat);
    const islands = new THREE.Mesh(hillGeometry([
      [2, -66, 5.2, 3.6, 3.0], [12, -70, 6.0, 4.0, 3.4], [22, -64, 4.6, 3.2, 2.8],
    ]), hillDark);
    ridge.castShadow = false;
    scene.add(ridge, islands);

    const tree = makeWorldTree();
    scene.add(tree.group);
    let treeView = 0;
    let treeTime = 0;
    const treeEye = new THREE.Vector3();
    const treeLook = new THREE.Vector3();
    const treeTurn = new THREE.Quaternion();
    const paintTree = (time: number) => {
      const { on, at } = treeNow.current;
      const passed = Math.min(0.1, time - treeTime);
      treeTime = time;
      tree.group.visible = on;
      const known = labels.findIndex((label) => label.id === "tree");
      if (on && known < 0) labels.push({ id: "tree", text: "World Tree", object: tree.top, lift: 0 });
      if (!on && known >= 0) labels.splice(known, 1);
      if (!on) return;
      if (at !== null && (keys.current.x || keys.current.z)) setTreeAt(null);
      tree.paint(TREE_ITEMS, time, at === null ? null : TREE_ITEMS[at]?.receipt_id ?? null);
      treeView = Math.max(0, Math.min(1, treeView + (at === null ? -passed : passed) / 0.9));
      if (shot || treeView <= 0) return;
      const ease = treeView * treeView * (3 - 2 * treeView);
      const narrow = camera.aspect < 1;
      treeEye.set(TREE_PLACE.x - 0.3, 1.9, TREE_PLACE.z + (narrow ? 7.4 : 6));
      treeLook.set(TREE_PLACE.x - (narrow ? 0 : 0.9), narrow ? 1.2 : 1.8, TREE_PLACE.z);
      camera.position.lerp(treeEye, ease);
      treeTurn.copy(camera.quaternion);
      const settled = camera.position.clone();
      camera.position.copy(treeEye);
      camera.lookAt(treeLook);
      camera.position.copy(settled);
      camera.quaternion.slerpQuaternions(treeTurn, camera.quaternion.clone(), ease);
      camera.fov += ((narrow ? 66 : 50) - camera.fov) * ease;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    };

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), mobile ? 0.16 : 0.22, 0.28, 0.94);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    const draco = new DRACOLoader();
    draco.setDecoderPath("/draco/");
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    const kit = new Map<string, THREE.Object3D>();
    const land = shoreLandmarks();
    const player = { x: land.welcome.x, z: land.welcome.z + 1.6 };
    const walker = { x: land.fire.x + 3, z: 1.1, goalX: land.table.x - 2, goalZ: 1.1, walking: true, pauseUntil: 0 };
    const labels: LabelSpot[] = [];
    const dressed = new THREE.Group();
    scene.add(dressed);
    const shadowGeo = new THREE.CircleGeometry(0.55, 10);
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x3a2a18, transparent: true, opacity: 0.3, depthWrite: false });
    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = 64;
    shadowCanvas.height = 64;
    const shadowCtx = shadowCanvas.getContext("2d");
    if (shadowCtx) {
      const gradient = shadowCtx.createRadialGradient(32, 32, 3, 32, 32, 30);
      gradient.addColorStop(0, "rgba(28, 16, 8, 0.78)");
      gradient.addColorStop(0.45, "rgba(28, 16, 8, 0.34)");
      gradient.addColorStop(1, "rgba(28, 16, 8, 0)");
      shadowCtx.fillStyle = gradient;
      shadowCtx.fillRect(0, 0, 64, 64);
    }
    const walkerShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.15),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false }),
    );
    walkerShadow.rotation.x = -Math.PI / 2;
    scene.add(walkerShadow);
    const portrait = (root.clientWidth || 1) / (root.clientHeight || 1) < 1;
    const eye = portrait ? { x: -5.4, z: 2.6 } : { x: -5.4, z: 4.6 };
    if (portrait) {
      player.x = SHORE_CAMERAS.phone.position[0] - eye.x;
      player.z = SHORE_CAMERAS.phone.position[2] - eye.z;
    }
    const origin = { ...player };
    const facing = new THREE.Vector3();
    const here = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.34, 28),
      new THREE.MeshBasicMaterial({ color: 0xffe9b0, transparent: true, opacity: 0.75, depthWrite: false }),
    );
    here.rotation.x = -Math.PI / 2;
    here.visible = !shot;
    scene.add(here);

    // The Tide Line, by Claude. Rules live in mechanics/tide-line.
    const tideGroup = new THREE.Group();
    tideGroup.visible = false;
    scene.add(tideGroup);
    const matte = (color: number, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });
    const tideMeshes = new Map<string, THREE.Object3D>();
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
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.27, 0.72, 10, 1, true), matte(0x1f8f86, { side: THREE.DoubleSide }));
    bin.position.set(TIDE_BIN.x, 0.36, TIDE_BIN.z);
    for (const item of tideNow.current.state.items) {
      const mesh = item.id === "bottle" ? bottle : item.id === "bag" ? bag : glass;
      mesh.position.set(item.x, item.id === "bag" ? 0.12 : 0.02, item.z);
      tideMeshes.set(item.id, mesh);
      if (item.id === "glass") tideFlag.position.set(item.x + 0.35, 0, item.z);
    }
    tideGroup.add(bottle, bag, glass, tideFlag, bin);
    let leftAt = 0;
    const paintTide = (time: number) => {
      const { on, state } = tideNow.current;
      tideGroup.visible = on && !shot;
      if (!on || shot) return;
      if (state.stage !== "left") leftAt = 0;
      else if (!leftAt) leftAt = time;
      const drift = leftAt ? Math.min(1, (time - leftAt) / 8) : 0;
      for (const item of state.items) {
        const mesh = tideMeshes.get(item.id);
        if (!mesh) continue;
        mesh.visible = item.state === "there" || item.state === "flagged" || (item.state === "gone" && drift < 1);
        mesh.position.z = item.z - drift * 6;
      }
      tideFlag.visible = state.items.some((item) => item.state === "flagged");
      tideDo.current({ type: "move", x: player.x, z: player.z });
    };
    const shadowSpots: { x: number; z: number; scale: number }[] = [];

    let frame = 0;
    let disposed = false;
    let dressKey = "";
    const started = performance.now();
    const flames: THREE.Object3D[] = [];
    let fireLight: THREE.PointLight | null = null;
    const flameCanvas = document.createElement("canvas");
    flameCanvas.width = 64;
    flameCanvas.height = 128;
    const flameCtx = flameCanvas.getContext("2d");
    if (flameCtx) {
      const glow = flameCtx.createRadialGradient(32, 86, 3, 32, 68, 48);
      glow.addColorStop(0, "rgba(255, 246, 196, 1)");
      glow.addColorStop(0.28, "rgba(255, 168, 48, 0.96)");
      glow.addColorStop(0.62, "rgba(255, 78, 18, 0.62)");
      glow.addColorStop(1, "rgba(180, 28, 0, 0)");
      flameCtx.fillStyle = glow;
      flameCtx.beginPath();
      flameCtx.moveTo(32, 6);
      flameCtx.bezierCurveTo(56, 46, 52, 104, 32, 122);
      flameCtx.bezierCurveTo(12, 104, 8, 46, 32, 6);
      flameCtx.fill();
    }
    const flameMap = new THREE.CanvasTexture(flameCanvas);
    flameMap.colorSpace = THREE.SRGBColorSpace;
    const restAnchor = new THREE.Object3D();
    scene.add(restAnchor);

    function contact(x: number, z: number, scale = 1) {
      shadowSpots.push({ x, z, scale });
    }

    function flushShadows() {
      if (!shadowSpots.length) return;
      const batch = new THREE.InstancedMesh(shadowGeo, shadowMat, shadowSpots.length);
      const dummy = new THREE.Object3D();
      shadowSpots.forEach((spot, index) => {
        dummy.position.set(spot.x, 0.03, spot.z);
        dummy.rotation.x = -Math.PI / 2;
        dummy.scale.setScalar(spot.scale);
        dummy.updateMatrix();
        batch.setMatrixAt(index, dummy.matrix);
      });
      dressed.add(batch);
      shadowSpots.length = 0;
    }

    function place(name: string, x: number, z: number, scale = 1, yaw = 0, y = 0) {
      const source = kit.get(name);
      if (!source) return null;
      const node = source.clone(true);
      node.position.set(x, y, z);
      node.scale.setScalar(scale);
      node.rotation.y = yaw;
      node.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = name === "palm" || name === "bamboo-hut" || name === "welcome-arch" || name === "shared-table";
          mesh.receiveShadow = true;
        }
      });
      dressed.add(node);
      if (name !== "longtail-boat") contact(x, z, Math.max(0.7, scale));
      return node;
    }

    function instance(name: string, spots: [number, number][], lift = 0, baseScale = 1, yaws?: number[]) {
      const source = kit.get(name);
      if (!source) return;
      source.updateMatrixWorld(true);
      const meshes: THREE.Mesh[] = [];
      source.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) meshes.push(child as THREE.Mesh);
      });
      const dummy = new THREE.Object3D();
      for (const mesh of meshes) {
        const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        const batch = new THREE.InstancedMesh(mesh.geometry, material, spots.length);
        batch.castShadow = name === "palm";
        spots.forEach((spot, index) => {
          dummy.position.set(spot[0], lift, spot[1]);
          dummy.rotation.y = yaws ? yaws[index] ?? 0 : index * 0.65;
          dummy.scale.setScalar(yaws ? baseScale : baseScale * (0.92 + (index % 3) * 0.07));
          dummy.updateMatrix();
          batch.setMatrixAt(index, dummy.matrix.clone().multiply(mesh.matrixWorld));
        });
        dressed.add(batch);
      }
      spots.forEach((spot) => contact(spot[0], spot[1], name === "palm" ? 1.35 : 0.7));
    }

    function dress() {
      dressed.clear();
      labels.length = 0;
      shadowSpots.length = 0;
      instance("palm", SHORE_PALMS.map(([x, z]) => [x, z] as [number, number]));
      instance("fern", [[-12, 9.4], [-4, 9.6], [4, 9.5], [12, 9.3], [17, 9.1]], 0.1);
      const welcome = place("welcome-arch", land.welcome.x, land.welcome.z);
      flames.length = 0;
      fireLight = null;
      const fire = place("fire-circle", land.fire.x, land.fire.z, 1.05);
      if (fire) {
        fire.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh && mesh.userData.flame) mesh.visible = false;
        });
        const flameMat = new THREE.MeshBasicMaterial({
          map: flameMap,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          opacity: 0.96,
        });
        for (const yaw of mobile ? [0, Math.PI / 2] : [0, Math.PI / 2, Math.PI / 4]) {
          const tongue = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.72), flameMat);
          tongue.position.y = 0.44;
          tongue.rotation.y = yaw;
          fire.add(tongue);
          flames.push(tongue);
        }
        fireLight = new THREE.PointLight(0xff8c2e, 2.4, 7);
        fireLight.position.set(0, 0.7, 0);
        fire.add(fireLight);
      }
      const table = place("shared-table", land.table.x, land.table.z, 1.55);
      if (welcome) welcome.rotation.y = land.gateYaw;
      if (welcome) labels.push({ id: "welcome", text: "Welcome circle", object: welcome, lift: 0.08 });
      if (fire) labels.push({ id: "fire", text: "Claude's fire", object: fire, lift: 0.08 });
      if (table) labels.push({ id: "table", text: "Shared Table", object: table, lift: 0.08 });
      const lanternSpots: [number, number][] = [];
      const flowerSpots: [number, number][] = [];
      for (const part of land.path) {
        if (part.kind === "path") continue;
        if (part.kind === "lantern") lanternSpots.push([part.x, part.z]);
        else if (part.kind === "flower") flowerSpots.push([part.x, part.z]);
        else {
          const asset = ASSET_FOR[part.kind];
          if (asset) place(asset, part.x, part.z, 0.95);
        }
      }
      for (const part of land.quiet) {
        if (part.kind === "path") continue;
        if (part.kind === "lantern") {
          lanternSpots.push([part.x, part.z]);
          continue;
        }
        const asset = ASSET_FOR[part.kind];
        const node = asset ? place(asset, part.x, part.z, 1.05) : null;
        if (node && part.kind === "bench") labels.push({ id: "quiet", text: "Quiet Path", object: node, lift: 0.08 });
      }
      instance("lantern", lanternSpots, 0, 0.95);
      const line = litPathLine().map((point) => toShore(point.lat, point.lng));
      const quietStones = land.quiet.filter((part) => part.kind === "path").map((part) => [part.x, part.z] as [number, number]);
      instance("path-stone", line.map((point) => [point.x, point.z] as [number, number]), 0, 0.58);
      if (quietStones.length) instance("path-stone", quietStones, 0, 0.7);
      place("dock", 4.4, shoreline(4.4) - 0.4, 1, Math.PI / 2);
      place("longtail-boat", 7.2, shoreline(7.2) - 3.4, 1, 0.35, 0.02);
      instance("bamboo-hut", SHORE_HUTS.map(([x, z]) => [x, z] as [number, number]), 0, 0.96, [0, 0.25]);
      place("bench", land.welcome.x + 2.4, land.welcome.z + 0.4, 1, -0.4);

      const landscape = [
        ...live.current.parcels.map((parcel) => parcel.sustainability),
        ...live.current.builds.map((build) => build.sustainability),
      ].slice(0, 6);
      const fernSpots: [number, number][] = [];
      const rockSpots: [number, number][] = [[-11, shoreline(-11) + 0.8], [14, shoreline(14) + 0.9]];
      landscape.forEach((score, index) => {
        const x = -16 + index * 6;
        if (score >= 60) {
          fernSpots.push([x, 10.6]);
          flowerSpots.push([x + 1.2, 10.1]);
        } else rockSpots.push([x, 10.5]);
      });
      if (fernSpots.length) instance("fern", fernSpots, 0.1, 1.1);
      if (flowerSpots.length) instance("flower", flowerSpots, 0, 1);
      instance("rock", rockSpots, 0, 0.85);
      instance("palm", land.arrivalPalms.map((palm) => [palm.x, palm.z] as [number, number]), 0, 1, land.arrivalPalms.map((palm) => palm.yaw));
      flushShadows();
    }

    const wayfinder = new THREE.Group();
    scene.add(wayfinder);
    const wayGlow = new THREE.PointLight(0xffe2a8, 2.4, 6);
    wayGlow.position.y = 1.15;
    wayfinder.add(wayGlow);
    const crew: { builder: ShoreBuilder; group: THREE.Group; x: number; z: number; goalX: number; goalZ: number; walking: boolean }[] = [];

    function syncCrew() {
      const visible = live.current.builders.filter((builder) => builder.id !== "grok").slice(0, 4);
      while (crew.length < visible.length) {
        const tint = [0xe7b15a, 0x7eb6e0, 0xd98aa4, 0x9dcea0][crew.length % 4];
        const group = makeFigure(tint);
        scene.add(group);
        crew.push({ builder: visible[crew.length], group, x: -4 + crew.length * 2.4, z: 6.4, goalX: 6, goalZ: 6, walking: false });
      }
      const resting: THREE.Object3D[] = [];
      visible.forEach((builder, index) => {
        const member = crew[index];
        member.builder = builder;
        const structure = live.current.structures.find((item) => item.builderId === builder.id);
        const rest = { x: 11.4 + index * 0.85, z: 5.5 };
        const work = structure
          ? shoreSpot(structure.lat, structure.lng, { x: 4 + index * 3, z: 5.6 })
          : shoreSpot(builder.lat, builder.lng, { x: 2 + index * 3.2, z: 5.8 });
        const building = BUILDING.has(builder.stage);
        member.goalX = building ? work.x : rest.x;
        member.goalZ = building ? work.z : rest.z;
        member.walking = building;
        if (building) {
          const existing = labels.find((label) => label.id === builder.id);
          const text = `${builder.name} · building`;
          if (existing) existing.text = text;
          else labels.push({ id: builder.id, text, object: member.group, lift: 0.08 });
        } else resting.push(member.group);
      });
      const restLabel = labels.find((label) => label.id === "resting");
      if (resting.length) {
        let sx = 0;
        let sz = 0;
        resting.forEach((figure) => {
          sx += figure.position.x;
          sz += figure.position.z;
        });
        restAnchor.position.set(sx / resting.length, 1.45, sz / resting.length);
        const text = resting.length === 1 ? "Builder resting" : `Builders resting (${resting.length})`;
        if (restLabel) {
          restLabel.text = text;
          restLabel.object = restAnchor;
        } else labels.push({ id: "resting", text, object: restAnchor, lift: 0.08 });
      } else if (restLabel) {
        labels.splice(labels.indexOf(restLabel), 1);
      }
    }

    Promise.all(SHORE_ASSETS.map((name) => loader.loadAsync(`/koh/${name}.glb`))).then((files) => {
      if (disposed) return;
      files.forEach((file, index) => kit.set(SHORE_ASSETS[index], file.scene));
      kit.forEach((rootNode) => {
        rootNode.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const next = mats.map((mat) => {
            const standard = mat as THREE.MeshStandardMaterial;
            if (standard.name === "fire") {
              mesh.userData.flame = true;
              return new THREE.MeshBasicMaterial({ color: 0xff8a32 });
            }
            if (standard.name === "lantern" || standard.name === "crystal") {
              standard.emissive.copy(standard.color);
              standard.emissiveIntensity = 1.35;
            }
            return mat;
          });
          mesh.material = Array.isArray(mesh.material) ? next : next[0];
          const painted = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of painted) {
            const named = mat as THREE.MeshStandardMaterial;
            if (named.name === "palm" || named.name === "palm_dark" || named.name === "leaf") named.side = THREE.DoubleSide;
          }
        });
      });
      dress();
      const figure = kit.get("wayfinder");
      if (figure) {
        const body = figure.clone(true);
        body.scale.setScalar(1.32);
        body.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = false;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            const standard = mat as THREE.MeshStandardMaterial;
            if (standard.name === "scarf") {
              standard.emissive = new THREE.Color(0x3ecfbf);
              standard.emissiveIntensity = 0.55;
            } else if (standard.name === "cloth") {
              standard.emissive = new THREE.Color(0xffd19a);
              standard.emissiveIntensity = 0.08;
            }
          }
        });
        wayfinder.add(body);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: sunSprite.material.map,
          color: 0xffe2a8,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }));
        halo.scale.set(2.1, 2.5, 1);
        halo.position.y = 1.15;
        wayfinder.add(halo);
      }
      labels.push({ id: "wayfinder", text: "AI Legend · Wayfinder", object: wayfinder, lift: 0.08 });
      syncCrew();
      setReady(true);
    }).catch(() => {
      if (!disposed) setReady(false);
    });

    function resize() {
      const width = root?.clientWidth || window.innerWidth || 1;
      const height = root?.clientHeight || window.innerHeight || 1;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      composer.setSize(width, height);
      bloom.setSize(width, height);
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(root);

    const onKey = (event: KeyboardEvent, down: boolean) => {
      const key = event.key.toLowerCase();
      if (key === "a" || key === "arrowleft") keys.current.x = down ? -1 : keys.current.x < 0 ? 0 : keys.current.x;
      if (key === "d" || key === "arrowright") keys.current.x = down ? 1 : keys.current.x > 0 ? 0 : keys.current.x;
      if (key === "w" || key === "arrowup") keys.current.z = down ? -1 : keys.current.z < 0 ? 0 : keys.current.z;
      if (key === "s" || key === "arrowdown") keys.current.z = down ? 1 : keys.current.z > 0 ? 0 : keys.current.z;
    };
    const down = (event: KeyboardEvent) => onKey(event, true);
    const up = (event: KeyboardEvent) => onKey(event, false);
    window.addEventListener("keydown", down);
    const tapRay = new THREE.Raycaster();
    const tapBall = new THREE.Sphere(new THREE.Vector3(TREE_PLACE.x, 2.1, TREE_PLACE.z), 1.7);
    const onTap = (event: MouseEvent) => {
      if (!treeNow.current.on || shot) return;
      const box = renderer.domElement.getBoundingClientRect();
      tapRay.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), camera);
      if (tapRay.ray.intersectsSphere(tapBall)) setTreeAt((at) => at ?? 0);
    };
    renderer.domElement.addEventListener("click", onTap);
    window.addEventListener("keyup", up);

    const swing = (figure: THREE.Object3D, time: number, walking: boolean) => {
      const amp = walking ? 0.55 : 0.08;
      const rate = walking ? 8 : 1.6;
      for (const name of ["ArmL", "LegR"]) {
        const limb = figure.getObjectByName(name);
        if (limb) limb.rotation.x = Math.sin(time * rate) * amp;
      }
      for (const name of ["ArmR", "LegL"]) {
        const limb = figure.getObjectByName(name);
        if (limb) limb.rotation.x = Math.sin(time * rate + Math.PI) * amp;
      }
    };

    const paintLabels = () => {
      const host = labelRef.current;
      if (!host) return;
      const width = root?.clientWidth || 1;
      const height = root?.clientHeight || 1;
      const placed: { id: string; x: number; y: number; w: number }[] = [];
      const rank = (id: string) => (id === "fire" || id === "wayfinder" ? 0 : id === "table" || id === "welcome" || id === "quiet" ? 1 : 2);
      const narrowView = width / height < 1;
      const nearest = new Set<string>();
      if (narrowView) {
        const rankedNear = labels.map((label) => {
          const box = new THREE.Box3().setFromObject(label.object);
          const anchor = new THREE.Vector3();
          if (box.isEmpty()) label.object.getWorldPosition(anchor);
          else anchor.set((box.min.x + box.max.x) * 0.5, box.max.y, (box.min.z + box.max.z) * 0.5);
          anchor.y += label.lift;
          const projected = anchor.clone().project(camera);
          const onScreen = projected.z < 1 && projected.x > -1.05 && projected.x < 1.05 && projected.y > -1.05 && projected.y < 1.05;
          return { id: label.id, distance: anchor.distanceTo(camera.position), onScreen };
        }).filter((item) => item.onScreen).sort((a, b) => a.distance - b.distance).slice(0, 3);
        for (const item of rankedNear) nearest.add(item.id);
      }
      const order = labels.map((label, index) => ({ label, index })).sort((a, b) => rank(a.label.id) - rank(b.label.id));
      labels.forEach((_, index) => {
        if (!host.children[index]) {
          const node = document.createElement("div");
          node.className = "shore-label";
          host.appendChild(node);
        }
      });
      order.forEach(({ label, index }) => {
        const node = host.children[index] as HTMLDivElement;
        node.textContent = label.text;
        if (narrowView && !nearest.has(label.id)) {
          node.style.opacity = "0";
          return;
        }
        const box = new THREE.Box3().setFromObject(label.object);
        const anchor = new THREE.Vector3();
        if (box.isEmpty()) label.object.getWorldPosition(anchor);
        else anchor.set((box.min.x + box.max.x) * 0.5, box.max.y, (box.min.z + box.max.z) * 0.5);
        const distance = anchor.distanceTo(camera.position);
        anchor.y += label.lift;
        const projected = anchor.clone().project(camera);
        let x = (projected.x * 0.5 + 0.5) * width;
        let y = (-projected.y * 0.5 + 0.5) * height;
        const narrow = width / height < 1;
        const half = Math.max(narrow ? 34 : 28, label.text.length * (narrow ? 3.9 : 3.4));
        const anchorX = x;
        const anchorY = y;
        const gapY = narrow ? 17 : 18;
        const nudges = narrow
          ? [[0, 0], [0, -16], [24, 0], [-24, 0], [24, -16], [-24, -16], [0, -28], [34, -8], [-34, -8], [0, 14]]
          : [[0, 0], [0, -16], [22, 0], [-22, 0], [0, -30], [28, -16], [-28, -16], [0, -44], [36, 0], [-36, 0]];
        let placedOk = false;
        for (const [dx, dy] of nudges) {
          const tx = x + dx;
          const ty = y + dy;
          const hit = placed.some((other) => Math.abs(other.x - tx) < other.w + half + 4 && Math.abs(other.y - ty) < gapY);
          if (!hit) {
            x = tx;
            y = ty;
            placedOk = true;
            break;
          }
        }
        const fade = distance <= 25 ? 1 : distance >= 52 ? 0 : 1 - (distance - 25) / 27;
        const minX = half + 8;
        const maxX = width - half - 8;
        if (x < minX || x > maxX) {
          x = Math.max(minX, Math.min(maxX, x));
          if (!narrow) y -= 18;
        }
        if (!narrow) {
          for (let step = 0; step < 4; step += 1) {
            const hit = placed.some((other) => Math.abs(other.x - x) < other.w + half + 4 && Math.abs(other.y - y) < 18);
            if (!hit) break;
            y -= 16;
          }
          const figure = placed.find((other) => other.id === "wayfinder");
          if (figure && label.id === "table" && Math.abs(figure.x - x) < figure.w + half && y > figure.y && y < figure.y + 150) {
            y = figure.y + 156;
          }
        }
        if (narrow) {
          for (let step = 0; step < 3; step += 1) {
            const hit = placed.some((other) => Math.abs(other.x - x) < other.w + half + 4 && Math.abs(other.y - y) < gapY);
            if (!hit) break;
            y -= 15;
          }
        }
        const drifted = narrow && (Math.abs(x - anchorX) > 42 || Math.abs(y - anchorY) > 30);
        const stillHit = placed.some((other) => Math.abs(other.x - x) < other.w + half + 4 && Math.abs(other.y - y) < gapY);
        const visible = placedOk && !drifted && !(narrow && stillHit) && fade > 0.08 && projected.z < 1 && y > 12 && y < height - 12;
        if (visible) placed.push({ id: label.id, x, y, w: half });
        node.style.transform = `translate(${x}px, ${y}px) translate(-50%, calc(-100% - 3px))`;
        node.style.opacity = visible ? String(fade) : "0";
      });
      while (host.children.length > labels.length) host.removeChild(host.lastChild as Node);
    };

    let lastTime = 0;
    const tick = () => {
      if (disposed) return;
      frame = requestAnimationFrame(tick);
      const time = (performance.now() - started) / 1000;
      const seconds = time - lastTime;
      lastTime = time;
      waterMat.uniforms.uTime.value = time;
      foam.position.y = 0.025 + Math.sin(time * 1.4) * 0.012;
      const fly = Math.min(1, time / 1.7);
      const ease = 1 - (1 - fly) ** 3;
      const nextKey = JSON.stringify({
        joy: live.current.joyMoments.map((moment) => moment.id),
        parcels: live.current.parcels.map((parcel) => [parcel.id, parcel.sustainability]),
        builds: live.current.builds,
      });
      if (kit.size && nextKey !== dressKey) {
        dressKey = nextKey;
        dress();
        labels.push({ id: "wayfinder", text: "AI Legend · Wayfinder", object: wayfinder, lift: 0.08 });
      }
      if (kit.size) syncCrew();

      if (!shot) {
        camera.getWorldDirection(facing);
        const next = stepShore(player, keys.current, facing, seconds, eye);
        player.x = next.x;
        player.z = next.z;
        here.position.set(player.x, 0.045, player.z);
      }
      paintTide(time);

      if (time > walker.pauseUntil) {
        const dx = walker.goalX - walker.x;
        const dz = walker.goalZ - walker.z;
        if (Math.hypot(dx, dz) < 0.25) {
          walker.walking = false;
          walker.pauseUntil = time + 2.4;
          walker.goalX = walker.goalX > 0 ? land.fire.x + 2.4 : land.table.x - 2.2;
        } else {
          walker.walking = true;
          walker.x += Math.sign(dx) * 0.04;
          walker.z += dz * 0.04;
        }
      } else walker.walking = false;
      if (shot === "phone") {
        walker.x = land.fire.x + 6.4;
        walker.z = 1.15;
        walker.goalX = land.table.x - 2.2;
        walker.goalZ = 1.15;
        walker.walking = false;
      }
      wayfinder.position.set(walker.x, Math.sin(time * (walker.walking ? 8 : 2)) * 0.03, walker.z);
      walkerShadow.position.set(walker.x, 0.03, walker.z);
      const flicker = 0.82 + Math.sin(time * 13.0) * 0.12 + Math.sin(time * 21.0) * 0.08;
      flames.forEach((flame, index) => {
        const pulse = flicker + Math.sin(time * 17.0 + index) * 0.08;
        flame.scale.set(0.9 + pulse * 0.16, 0.88 + pulse * 0.18, 1);
        flame.rotation.z = Math.sin(time * 9.0 + index) * 0.08;
        const mat = (flame as THREE.Mesh).material as THREE.MeshBasicMaterial;
        if (mat) mat.opacity = 0.72 + pulse * 0.28;
      });
      if (fireLight) fireLight.intensity = 1.5 + flicker * 1.7;
      wayfinder.rotation.y = Math.atan2(walker.goalX - walker.x, walker.goalZ - walker.z);
      swing(wayfinder, time, walker.walking);

      crew.forEach((member) => {
        const bx = member.goalX - member.x;
        const bz = member.goalZ - member.z;
        if (Math.hypot(bx, bz) < 0.28) member.walking = false;
        else {
          member.walking = true;
          member.x += Math.sign(bx) * 0.035;
          member.z += Math.sign(bz) * 0.035;
        }
        if (shot) {
          member.x = member.goalX;
          member.z = member.goalZ;
          member.walking = false;
        }
        member.group.position.set(member.x, 0, member.z);
        swing(member.group, time, member.walking);
      });
      const restingNow = crew.filter((member) => member.builder && !BUILDING.has(member.builder.stage));
      if (restingNow.length) {
        const sx = restingNow.reduce((sum, member) => sum + member.x, 0) / restingNow.length;
        const sz = restingNow.reduce((sum, member) => sum + member.z, 0) / restingNow.length;
        restAnchor.position.set(sx, 1.45, sz);
      }

      const framed = shot && preset ? preset : frameFireRef.current ? SHORE_CAMERAS[mobile ? "phone" : "desktop"] : null;
      if (framed) {
        camera.fov = framed.fov;
        camera.position.set(framed.position[0], framed.position[1], framed.position[2]);
        camera.lookAt(framed.target[0], framed.target[1], framed.target[2]);
        camera.updateProjectionMatrix();
      } else {
        const viewW = root?.clientWidth || 1;
        const viewH = root?.clientHeight || 1;
        const narrow = viewW / viewH < 1;
        if (narrow) {
          const dx = player.x - origin.x;
          const dz = player.z - origin.z;
          const phone = SHORE_CAMERAS.phone;
          camera.fov = phone.fov;
          camera.position.set(phone.position[0] + dx, phone.position[1], phone.position[2] + dz);
          camera.lookAt(phone.target[0] + dx, phone.target[1], phone.target[2] + dz);
        } else {
          const height = mobile ? 2.4 - ease * 1.35 : 3.2 - ease * 1.85;
          camera.fov = mobile ? 72 : 46;
          camera.position.set(player.x - 5.4, height, player.z + 4.6);
          camera.lookAt(player.x + 9.2, 0.85, player.z - 2.6);
        }
        camera.updateProjectionMatrix();
      }
      paintTree(time);
      renderer.info.reset();
      composer.render();
      paintLabels();
      if (shot) {
        (window as Window & { __shoreDraws?: number }).__shoreDraws = renderer.info.render.calls;
      }
    };
    tick();

    stopShore = () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      draco.dispose();
      composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === root) root.removeChild(renderer.domElement);
    };
    };
    if (!sharedScene) {
      startShore();
    } else {
      void mountSharedScene(root, shot).then((handle) => {
        if (cancelled) {
          handle?.dispose();
          return;
        }
        if (handle) {
          stopShore = () => handle.dispose();
          setReady(true);
          return;
        }
        startShore();
      }).catch(() => {
        if (!cancelled) startShore();
      });
    }
    return () => {
      cancelled = true;
      stopShore();
    };
  }, [shot, sharedScene]);

  useEffect(() => {
    setShoreAmbience(soundOn);
    return () => setShoreAmbience(false);
  }, [soundOn]);

  const hold = (x: number, z: number) => {
    keys.current = { x, z };
  };

  return (
    <section className="shore" aria-label="Koh Phangan shore" data-shore-ready={ready ? "1" : "0"}>
      <div ref={hostRef} className="shore-canvas" />
      <div ref={labelRef} className="shore-labels" />
      {!shot && !frameFire && (
        <div className="shore-hud">
          <p className="eyebrow">Koh Phangan shore</p>
          <p>{tideLine ? tideText(tide) : LIT_PATH_SENTENCE}</p>
          {tideLine && tide.stage === "asking" && (
            <div className="shore-tide">
              <button type="button" className="choice" onClick={() => tideDo.current({ type: "carry" })}>Carry it to the bin</button>
              <button type="button" className="choice" onClick={() => tideDo.current({ type: "leave" })}>Leave it for someone else</button>
            </div>
          )}
          {tideLine && tide.stage === "left" && (
            <div className="shore-tide">
              <button type="button" className="choice" onClick={() => tideDo.current({ type: "again" })}>Turn the tide back</button>
            </div>
          )}
          {tideLine && tide.stage === "clean" && <p>For real: {TIDE_ACTION}</p>}
          <p className="fine">{ready ? "Walk with the pad or the arrow keys. The globe is still here when you leave." : "Flying down to the welcome circle."}</p>
          <button type="button" className="choice shore-back" onClick={onClose}><span className="shore-back-full">Back to the globe</span><span className="shore-back-short">Back</span></button>
        </div>
      )}
      {!shot && !frameFire && worldTree && ready && treeAt === null && (
        <button type="button" className="choice shore-tree-open" onClick={() => setTreeAt(0)}>Visit the World Tree</button>
      )}
      {!shot && !frameFire && worldTree && treeAt !== null && (
        <div className="shore-tree" role="dialog" aria-label="The World Tree">
          <p className="eyebrow">World Tree · {treeCount(TREE_ITEMS)}</p>
          {TREE_ITEMS[treeAt] ? (
            <div aria-live="polite">
              <p><b>{TREE_WORDS[TREE_ITEMS[treeAt].stage]}: {TREE_ITEMS[treeAt].title}</b></p>
              <p>Made by {TREE_ITEMS[treeAt].maker}. {TREE_ITEMS[treeAt].note}</p>
            </div>
          ) : <p>Nothing has been submitted yet.</p>}
          <p className="fine">Grows only from recorded work. Copied from the shared record on {SHARED_RECORD.copied}, not live.</p>
          <div className="shore-tree-row">
            {TREE_ITEMS.length > 1 && <button type="button" className="choice" onClick={() => setTreeAt((treeAt + 1) % TREE_ITEMS.length)}>Next ({treeAt + 1} of {TREE_ITEMS.length})</button>}
            <button type="button" className="choice" onClick={() => setTreeAt(null)}>Walk on</button>
          </div>
        </div>
      )}
      {!shot && !frameFire && treeAt === null && (
        <div className="shore-pad" aria-label="Walk">
          <button type="button" onPointerDown={() => hold(0, -1)} onPointerUp={() => hold(0, 0)} onPointerCancel={() => hold(0, 0)}>Ahead</button>
          <button type="button" onPointerDown={() => hold(-1, 0)} onPointerUp={() => hold(0, 0)} onPointerCancel={() => hold(0, 0)}>Left</button>
          <button type="button" onPointerDown={() => hold(1, 0)} onPointerUp={() => hold(0, 0)} onPointerCancel={() => hold(0, 0)}>Right</button>
          <button type="button" onPointerDown={() => hold(0, 1)} onPointerUp={() => hold(0, 0)} onPointerCancel={() => hold(0, 0)}>Back</button>
        </div>
      )}
    </section>
  );
}
