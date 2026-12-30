"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EXAMPLE_AVATARS, REGIONS, type Stage } from "@/lib/game";
import { CLAUDE_FIRE, LIT_PATH_CENTER, SHARED_TABLE, litPathLine, quietPathParts } from "@/lib/litPath";

export type GlobeLayer = "classic" | "enhanced" | "etheric";

export type GlobePlayer = {
  name: string;
  lat: number;
  lng: number;
  stage: Stage;
  points: number;
} | null;

export type GlobeBond = {
  fromLat: number;
  fromLng: number;
  toLat: number;
  toLng: number;
  example: boolean;
};

export type GlobeVision = {
  lat: number;
  lng: number;
  support: number;
};

export type GlobeCharacter = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  stage: Stage;
  points: number;
  mine?: boolean;
  ghost?: boolean;
  legend?: boolean;
  onMission?: boolean;
};

type Props = {
  layer: GlobeLayer;
  player: GlobePlayer;
  spread: number;
  classicLift: number;
  selectedId: string | null;
  focus: { lat: number; lng: number; nonce: number } | null;
  bonds?: GlobeBond[];
  visions?: GlobeVision[];
  characters?: GlobeCharacter[];
  showObservers?: boolean;
  heat?: { lat: number; lng: number; need: number }[];
  ghosts?: GlobeCharacter[];
  threads?: { fromLat: number; fromLng: number; toLat: number; toLng: number }[];
  spreads?: { fromLat: number; fromLng: number; toLat: number; toLng: number; label: string }[];
  adoptions?: { fromLat: number; fromLng: number; toLat: number; toLng: number; direction: "human_to_ai" | "ai_to_human"; label: string }[];
  aiPlayers?: { id: string; name: string; lat: number; lng: number; marker?: string; color?: number }[];
  lightReach?: number;
  futureBranches?: { id: string; glow: number; hue: number; dLat: number; dLng: number; chosen: boolean; collapsed: boolean }[];
  hallGlow?: boolean;
  showParcels?: boolean;
  parcels?: { id: string; name: string; lat: number; lng: number; stewardName: string; heldShares: number; totalShares: number; myShares: number; sustainability: number }[];
  hosts?: { id: string; name: string; lat: number; lng: number; status: string }[];
  showJoy?: boolean;
  joyMoments?: { id: string; lat: number; lng: number; glow: number; label: string }[];
  showBuilders?: boolean;
  builders?: { id: string; name: string; lat: number; lng: number; stage: string }[];
  builderStructures?: { id: string; lat: number; lng: number; lit: boolean; label: string }[];
  builderBeams?: { fromLat: number; fromLng: number; toLat: number; toLng: number }[];
  showQuests?: boolean;
  quests?: { id: string; lat: number; lng: number; lit: boolean; label: string }[];
  onSelect: (id: string | null) => void;
  onReady?: () => void;
};

const STAGE_COLOR: Record<Stage, number> = {
  Moment: 0xf4efe4,
  Story: 0x7ee0d2,
  Journey: 0xf0c36a,
  Saga: 0xff9d62,
  Legacy: 0xfff4c8,
};

const LIT_PATH_GLOBE_SCALE = 780;

function scaledLitPoint(lat: number, lng: number, radius: number) {
  const origin = latLngToVector3(LIT_PATH_CENTER.lat, LIT_PATH_CENTER.lng, 1);
  const point = latLngToVector3(lat, lng, 1);
  return origin.clone().add(point.sub(origin).multiplyScalar(LIT_PATH_GLOBE_SCALE)).normalize().multiplyScalar(radius);
}

function latLngToVector3(lat: number, lng: number, radius: number) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

function makeGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.Texture();
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.25, "rgba(255,236,190,0.7)");
  gradient.addColorStop(0.55, "rgba(255,196,110,0.22)");
  gradient.addColorStop(1, "rgba(255,180,80,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function wrapLng(lng: number) {
  let value = lng;
  while (value > 180) value -= 360;
  while (value < -180) value += 360;
  return value;
}

function paintFutureTimelines(
  canvas: HTMLCanvasElement,
  player: NonNullable<GlobePlayer>,
  branches: NonNullable<Props["futureBranches"]>,
  elapsed: number,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const paint = (x: number, y: number, radius: number, hue: number, alpha: number) => {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `hsla(${hue}, 95%, 78%, ${alpha})`);
    gradient.addColorStop(0.35, `hsla(${hue}, 90%, 62%, ${alpha * 0.4})`);
    gradient.addColorStop(1, `hsla(${hue}, 80%, 50%, 0)`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    if (x < radius) paint(x + canvas.width, y, radius, hue, alpha);
    else if (x > canvas.width - radius) paint(x - canvas.width, y, radius, hue, alpha);
  };

  for (const [index, branch] of branches.entries()) {
    const shimmer = branch.chosen ? 1 : 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(elapsed * 2.6 + index * 1.7));
    const magnitude = Math.hypot(branch.dLat, branch.dLng) || 1;
    const dirLat = branch.dLat / magnitude;
    const dirLng = branch.dLng / magnitude;
    const reach = 12 + branch.glow * 28;
    const steps = 14;
    const baseAlpha = branch.collapsed ? 0.07 : branch.chosen ? 0.62 : 0.2;
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps;
      const lat = Math.max(-78, Math.min(78, player.lat + dirLat * reach * t));
      const lng = wrapLng(player.lng + dirLng * reach * t);
      const x = ((lng + 180) / 360) * canvas.width;
      const y = ((90 - lat) / 180) * canvas.height;
      const radius = (branch.chosen ? 9 : 6) + (8 + branch.glow * 16) * (0.4 + t * 0.8);
      const alpha = baseAlpha * shimmer * (0.7 + 0.3 * (1 - t));
      paint(x, y, radius, branch.hue, alpha);
    }
  }
}

function paintGlow(
  canvas: HTMLCanvasElement,
  spread: number,
  player: GlobePlayer,
  visions: GlobeVision[],
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.globalCompositeOperation = "source-over";

  const spots = EXAMPLE_AVATARS.map((avatar) => {
    const region = REGIONS.find((item) => item.id === avatar.regionId);
    return {
      lat: region?.lat ?? 0,
      lng: region?.lng ?? 0,
      weight: 0.45 + avatar.points / 700,
      hue: avatar.stage === "Legacy" || avatar.stage === "Saga" ? 40 : 172,
    };
  });
  if (player) {
    spots.push({
      lat: player.lat,
      lng: player.lng,
      weight: 0.85 + Math.min(player.points, 400) / 400,
      hue: 38,
    });
  }
  for (const vision of visions) {
    spots.push({
      lat: vision.lat,
      lng: vision.lng,
      weight: 0.35 + Math.min(vision.support, 12) / 16,
      hue: 46,
    });
  }

  const paint = (x: number, y: number, radius: number, hue: number, alpha: number) => {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `hsla(${hue}, 95%, 78%, ${alpha})`);
    gradient.addColorStop(0.28, `hsla(${hue}, 90%, 62%, ${alpha * 0.45})`);
    gradient.addColorStop(1, `hsla(${hue}, 80%, 50%, 0)`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  };

  for (const spot of spots) {
    const x = ((spot.lng + 180) / 360) * width;
    const y = ((90 - spot.lat) / 180) * height;
    const radius = (7 + spot.weight * 10) * (0.55 + spread * 0.85);
    const alpha = 0.42 + spread * 0.28;
    paint(x, y, radius, spot.hue, alpha);
    if (x < radius) paint(x + width, y, radius, spot.hue, alpha);
    else if (x > width - radius) paint(x - width, y, radius, spot.hue, alpha);
  }
}

export function GlobeCanvas({
  layer,
  player,
  spread,
  classicLift,
  selectedId,
  focus,
  bonds = [],
  visions = [],
  characters = [],
  showObservers = true,
  heat = [],
  ghosts = [],
  threads = [],
  spreads = [],
  adoptions = [],
  aiPlayers = [],
  futureBranches = [],
  hallGlow = false,
  lightReach = 1,
  showParcels = true,
  parcels = [],
  hosts = [],
  showJoy = false,
  joyMoments = [],
  showBuilders = false,
  builders = [],
  builderStructures = [],
  builderBeams = [],
  showQuests = true,
  quests = [],
  onSelect,
  onReady,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({
    layer, player, spread, classicLift, selectedId, focus, bonds, visions, characters, showObservers, heat, ghosts, threads, spreads, adoptions, aiPlayers, futureBranches, hallGlow, lightReach, showParcels, parcels, hosts, showJoy, joyMoments, showBuilders, builders, builderStructures, builderBeams, showQuests, quests, onSelect, onReady,
  });
  stateRef.current = {
    layer, player, spread, classicLift, selectedId, focus, bonds, visions, characters, showObservers, heat, ghosts, threads, spreads, adoptions, aiPlayers, futureBranches, hallGlow, lightReach, showParcels, parcels, hosts, showJoy, joyMoments, showBuilders, builders, builderStructures, builderBeams, showQuests, quests, onSelect, onReady,
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const root = host;

    const mobile = window.matchMedia("(max-width: 720px)").matches;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let readySent = false;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40);
    const restDistance = mobile ? 3.9 : 2.55;
    const introDistance = mobile ? 6.1 : 5.6;
    camera.position.copy(latLngToVector3(8, 78, reduceMotion ? restDistance : introDistance));

    const renderer = new THREE.WebGLRenderer({
      antialias: !mobile,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
    renderer.setClearColor(0x07060c, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    root.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = mobile ? 2.6 : 1.55;
    controls.maxDistance = reduceMotion ? 4.4 : 6.4;
    controls.rotateSpeed = 0.55;
    controls.autoRotate = !reduceMotion;
    controls.autoRotateSpeed = 0.22;
    controls.zoomSpeed = 0.7;

    const loader = new THREE.TextureLoader();
    let dayReady = false;
    const dayTex = loader.load("/textures/earth_day.webp", () => {
      dayReady = true;
    });
    const nightTex = new THREE.Texture();
    const specTex = new THREE.Texture();
    const cloudTex = new THREE.Texture();
    dayTex.colorSpace = THREE.NoColorSpace;
    nightTex.colorSpace = THREE.NoColorSpace;
    dayTex.anisotropy = mobile ? 2 : 8;
    nightTex.anisotropy = mobile ? 2 : 8;
    let extrasStarted = false;
    const loadExtras = () => {
      if (extrasStarted) return;
      extrasStarted = true;
      loader.load("/textures/earth_night.webp", (texture) => {
        texture.colorSpace = THREE.NoColorSpace;
        texture.anisotropy = mobile ? 2 : 8;
        nightTex.image = texture.image;
        nightTex.needsUpdate = true;
      });
      loader.load("/textures/earth_specular.webp", (texture) => {
        specTex.image = texture.image;
        specTex.needsUpdate = true;
      });
      loader.load("/textures/earth_clouds.webp", (texture) => {
        cloudTex.image = texture.image;
        cloudTex.needsUpdate = true;
      });
    };

    const glowCanvas = document.createElement("canvas");
    glowCanvas.width = mobile ? 512 : 1024;
    glowCanvas.height = mobile ? 256 : 512;
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    glowTex.colorSpace = THREE.NoColorSpace;
    glowTex.needsUpdate = true;

    const sunDirection = latLngToVector3(18, 42, 1).normalize();

    const earthMat = new THREE.ShaderMaterial({
      uniforms: {
        dayTexture: { value: dayTex },
        nightTexture: { value: nightTex },
        specularTexture: { value: specTex },
        glowTexture: { value: glowTex },
        sunDirection: { value: sunDirection },
        enhancedMix: { value: 0 },
        classicLift: { value: 0 },
        time: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vPosW;
        void main() {
          vUv = uv;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vPosW = world.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform sampler2D dayTexture;
        uniform sampler2D nightTexture;
        uniform sampler2D specularTexture;
        uniform sampler2D glowTexture;
        uniform vec3 sunDirection;
        uniform float enhancedMix;
        uniform float classicLift;
        uniform float time;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vPosW;
        void main() {
          vec3 dayColor = texture2D(dayTexture, vUv).rgb;
          vec3 nightColor = texture2D(nightTexture, vUv).rgb;
          float specularStrength = texture2D(specularTexture, vUv).r;
          vec3 normal = normalize(vNormalW);
          vec3 sunDir = normalize(sunDirection);
          float intensity = dot(normal, sunDir);
          float dayAmount = smoothstep(-0.18, 0.28, intensity);

          dayColor = mix(dayColor, min(dayColor * 1.16 + vec3(0.035, 0.03, 0.015), vec3(1.0)), classicLift);
          nightColor *= 1.0 + classicLift * 0.95;

          vec3 viewDir = normalize(cameraPosition - vPosW);
          vec3 halfDir = normalize(sunDir + viewDir);
          float spec = pow(max(dot(normal, halfDir), 0.0), 36.0) * specularStrength;

          vec3 lit = dayColor * (0.16 + 0.98 * max(intensity, 0.0));
          lit += vec3(0.45, 0.55, 0.62) * spec * 0.42;
          vec3 night = nightColor * vec3(1.05, 0.86, 0.58) * 1.65 + dayColor * (0.03 + classicLift * 0.05);
          vec3 color = mix(night, lit, dayAmount);

          vec4 glowSample = texture2D(glowTexture, vUv);
          float glow = glowSample.a;
          float pulse = 0.9 + 0.1 * sin(time * 1.5 + vUv.y * 18.0);
          vec3 enhanced = color * vec3(0.92, 0.97, 1.04);
          enhanced += glowSample.rgb * glow * pulse * (1.05 + classicLift * 0.35);
          enhanced += vec3(1.0, 0.82, 0.46) * glow * 0.12;
          color = mix(color, enhanced, enhancedMix);

          float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.4);
          color += mix(vec3(0.25, 0.45, 0.8), vec3(0.95, 0.72, 0.38), enhancedMix) * fresnel * 0.18;

          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });

    const segments = mobile ? 64 : 96;
    const earth = new THREE.Mesh(new THREE.SphereGeometry(1, segments, segments), earthMat);
    scene.add(earth);
    camera.position.copy(latLngToVector3(8, 78, reduceMotion ? restDistance : introDistance));

    const cloudMat = new THREE.MeshLambertMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.012, segments, segments), cloudMat);
    scene.add(clouds);

    const atmosphereMat = new THREE.ShaderMaterial({
      uniforms: {
        glowColor: { value: new THREE.Color(0x7eb6ff) },
        enhancedMix: { value: 0 },
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vPosW;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vPosW = world.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform vec3 glowColor;
        uniform float enhancedMix;
        varying vec3 vNormalW;
        varying vec3 vPosW;
        void main() {
          vec3 viewDir = normalize(cameraPosition - vPosW);
          float fresnel = pow(1.0 - abs(dot(normalize(vNormalW), viewDir)), 2.6);
          vec3 gold = vec3(1.0, 0.74, 0.38);
          vec3 color = mix(glowColor, gold, enhancedMix * 0.65);
          gl_FragColor = vec4(color, fresnel * (0.55 + enhancedMix * 0.2));
        }
      `,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(1.16, 64, 64), atmosphereMat);
    scene.add(atmosphere);

    const etherMat = new THREE.MeshBasicMaterial({
      color: 0xb9a6ff,
      transparent: true,
      opacity: 0.0,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const ether = new THREE.Mesh(new THREE.SphereGeometry(1.34, 48, 48), etherMat);
    scene.add(ether);
    const aurora = new THREE.Mesh(
      new THREE.TorusGeometry(1.28, 0.035, 12, 80),
      new THREE.MeshBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.0 }),
    );
    aurora.rotation.x = Math.PI / 2.4;
    scene.add(aurora);

    const ghostRoot = new THREE.Group();
    scene.add(ghostRoot);
    type GhostView = { id: string; group: THREE.Group; trail: THREE.Line; legend: boolean; onMission: boolean; lat: number; lng: number; radius: number };
    const ghostViews: GhostView[] = [];

    function rebuildGhosts(next: GlobeCharacter[]) {
      while (ghostRoot.children.length) {
        const child = ghostRoot.children[0];
        ghostRoot.remove(child);
      }
      for (let i = hitTargets.length - 1; i >= 0; i -= 1) {
        if (String(hitTargets[i].userData.avatarId ?? "").startsWith("legend-") || String(hitTargets[i].userData.avatarId ?? "").startsWith("char-")) {
          hitTargets.splice(i, 1);
        }
      }
      ghostViews.length = 0;
      for (const ghost of next) {
        const group = new THREE.Group();
        const figure = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.012, 0.03, 3, 8),
          new THREE.MeshBasicMaterial({ color: ghost.legend ? 0xd7c8ff : 0xb7d7ff, transparent: true, opacity: 0.42 }),
        );
        figure.position.y = 0.03;
        const hit = new THREE.Mesh(
          new THREE.SphereGeometry(0.05, 8, 8),
          new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
        );
        hit.userData.avatarId = ghost.id;
        group.add(figure, hit);
        hitTargets.push(hit);
        const trail = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
          new THREE.LineBasicMaterial({ color: 0xd7c8ff, transparent: true, opacity: 0.28 }),
        );
        ghostRoot.add(group, trail);
        ghostViews.push({
          id: ghost.id,
          group,
          trail,
          legend: Boolean(ghost.legend),
          onMission: Boolean(ghost.onMission),
          lat: ghost.lat,
          lng: ghost.lng,
          radius: ghost.legend && !ghost.onMission ? 1.3 : 1.04,
        });
      }
    }

    const threadGroup = new THREE.Group();
    scene.add(threadGroup);
    const spreadGroup = new THREE.Group();
    scene.add(spreadGroup);
    const spreadLabels: HTMLDivElement[] = [];
    const adoptionGroup = new THREE.Group();
    scene.add(adoptionGroup);
    const aiRoot = new THREE.Group();
    scene.add(aiRoot);
    const aiLabels: HTMLDivElement[] = [];
    const parcelRoot = new THREE.Group();
    scene.add(parcelRoot);
    const parcelLabels: HTMLDivElement[] = [];
    const hostRoot = new THREE.Group();
    scene.add(hostRoot);
    const hostLabels: HTMLDivElement[] = [];
    const joyRoot = new THREE.Group();
    scene.add(joyRoot);
    const joyLabels: HTMLDivElement[] = [];
    const builderRoot = new THREE.Group();
    scene.add(builderRoot);
    const builderLabels: HTMLDivElement[] = [];
    const beamRoot = new THREE.Group();
    scene.add(beamRoot);
    const questRoot = new THREE.Group();
    scene.add(questRoot);
    const questLabels: HTMLDivElement[] = [];
    const pathRoot = new THREE.Group();
    scene.add(pathRoot);
    const pathLabels: HTMLDivElement[] = [];

    scene.add(new THREE.AmbientLight(0x9eb6d4, 0.55));
    const sun = new THREE.DirectionalLight(0xfff1d2, 1.35);
    sun.position.copy(sunDirection).multiplyScalar(4);
    scene.add(sun);

    const starCount = mobile ? 900 : 1800;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const radius = 12 + Math.random() * 16;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = radius * Math.cos(phi);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: 0xf7f1e4,
        size: mobile ? 0.035 : 0.028,
        transparent: true,
        opacity: reduceMotion ? 0.85 : 0.28,
        depthWrite: false,
      }),
    );
    scene.add(stars);

    const glowSprite = makeGlowTexture();
    const avatarRoot = new THREE.Group();
    scene.add(avatarRoot);
    const hitTargets: THREE.Object3D[] = [];

    type AvatarView = {
      id: string;
      name: string;
      group: THREE.Group;
      halo: THREE.Sprite;
      ring: THREE.Mesh;
      label: HTMLDivElement;
    };

    const labelLayer = document.createElement("div");
    labelLayer.className = "globe-labels";
    root.appendChild(labelLayer);
    const views: AvatarView[] = [];

    function addAvatar(id: string, name: string, lat: number, lng: number, stage: Stage, playerAvatar: boolean) {
      const group = new THREE.Group();
      const normal = latLngToVector3(lat, lng, 1).normalize();
      group.position.copy(normal.clone().multiplyScalar(1.018));
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);

      const color = playerAvatar ? 0xffd27a : STAGE_COLOR[stage];
      const scale = playerAvatar ? 1.35 : 1;
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.016 * scale, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xfff6e4 }),
      );
      body.position.y = 0.02;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.008 * scale, 10, 10),
        new THREE.MeshBasicMaterial({ color }),
      );
      head.position.y = 0.02;
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowSprite,
          color,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0.95,
        }),
      );
      halo.scale.set(playerAvatar ? 0.16 : 0.11, playerAvatar ? 0.16 : 0.11, 1);
      halo.position.y = 0.03;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.024, 0.032, 28),
        new THREE.MeshBasicMaterial({
          color: playerAvatar ? 0xffe7b0 : color,
          transparent: true,
          opacity: 0.0,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.006;
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0016 * scale, 0.005 * scale, 0.07 * scale, 6),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        }),
      );
      beam.position.y = 0.028 * scale;
      beam.visible = false;
      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 8, 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
      );
      hit.position.y = 0.02;
      hit.userData.avatarId = id;
      group.add(beam, body, head, halo, ring, hit);
      avatarRoot.add(group);
      hitTargets.push(hit);
      const label = document.createElement("div");
      label.className = playerAvatar ? "globe-label player" : id === "wayfinder" ? "globe-label wayfinder-label" : "globe-label";
      label.textContent = name;
      label.addEventListener("click", (event) => {
        event.stopPropagation();
        stateRef.current.onSelect(id);
      });
      labelLayer.appendChild(label);
      views.push({ id, name, group, halo, ring, label });
    }

    for (const avatar of EXAMPLE_AVATARS) {
      const region = REGIONS.find((item) => item.id === avatar.regionId);
      if (!region) continue;
      const nudge = avatar.regionId === "koh-phangan" ? 1.15 : 0;
      addAvatar(avatar.id, avatar.name, region.lat + nudge * 0.35, region.lng + nudge, avatar.stage, false);
    }

    let memberKey = "";
    function syncMembers(next: GlobeCharacter[]) {
      const live = next.filter((character) => !character.id.startsWith("ex-"));
      const key = live.map((character) => `${character.id}:${character.name}:${character.lat}:${character.lng}:${character.stage}`).join("|");
      if (key === memberKey) return;
      for (const view of [...views]) {
        if (view.id.startsWith("ex-") || view.id === "player") continue;
        avatarRoot.remove(view.group);
        view.label.remove();
        views.splice(views.indexOf(view), 1);
        const hitIndex = hitTargets.findIndex((item) => item.userData.avatarId === view.id);
        if (hitIndex >= 0) hitTargets.splice(hitIndex, 1);
      }
      for (const character of live) {
        addAvatar(character.id, character.name, character.lat, character.lng, character.stage, false);
      }
      memberKey = key;
    }

    let playerViewId = "";
    function syncPlayer(next: GlobePlayer) {
      const existing = views.find((view) => view.id === "player");
      if (!next) {
        if (existing) {
          avatarRoot.remove(existing.group);
          existing.label.remove();
          const index = views.indexOf(existing);
          if (index >= 0) views.splice(index, 1);
          const hitIndex = hitTargets.findIndex((item) => item.userData.avatarId === "player");
          if (hitIndex >= 0) hitTargets.splice(hitIndex, 1);
          playerViewId = "";
        }
        return;
      }
      const key = `${next.name}:${next.lat}:${next.lng}:${next.stage}`;
      if (existing && playerViewId === key) return;
      if (existing) {
        avatarRoot.remove(existing.group);
        existing.label.remove();
        views.splice(views.indexOf(existing), 1);
        const hitIndex = hitTargets.findIndex((item) => item.userData.avatarId === "player");
        if (hitIndex >= 0) hitTargets.splice(hitIndex, 1);
      }
      addAvatar("player", next.name, next.lat, next.lng, next.stage, true);
      playerViewId = key;
    }

    const arcGroup = new THREE.Group();
    scene.add(arcGroup);
    const droneGroup = new THREE.Group();
    scene.add(droneGroup);
    const droneMeshes: THREE.Mesh[] = [];

    function clearGroup(group: THREE.Group) {
      while (group.children.length) {
        const child = group.children[0];
        group.remove(child);
        if (child instanceof THREE.Line || child instanceof THREE.Mesh) {
          child.geometry.dispose();
          (child.material as THREE.Material).dispose();
        }
      }
    }

    function rebuildArcs(enhanced: boolean, links: GlobeBond[]) {
      clearGroup(arcGroup);
      if (!enhanced) return;
      const hubs = EXAMPLE_AVATARS.filter((avatar) => avatar.stage === "Saga" || avatar.stage === "Legacy");
      for (let i = 0; i < hubs.length; i += 1) {
        const a = REGIONS.find((region) => region.id === hubs[i].regionId);
        const b = REGIONS.find((region) => region.id === hubs[(i + 1) % hubs.length].regionId);
        if (!a || !b) continue;
        const start = latLngToVector3(a.lat, a.lng, 1.02);
        const end = latLngToVector3(b.lat, b.lng, 1.02);
        const mid = start.clone().add(end).normalize().multiplyScalar(1.28);
        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        const geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(32));
        arcGroup.add(new THREE.Line(geometry, new THREE.LineBasicMaterial({
          color: 0xf0c36a,
          transparent: true,
          opacity: 0.22,
        })));
      }
      for (const link of links) {
        const start = latLngToVector3(link.fromLat, link.fromLng, 1.03);
        const end = latLngToVector3(link.toLat, link.toLng, 1.03);
        const mid = start.clone().add(end).normalize().multiplyScalar(1.22);
        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        const geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(28));
        arcGroup.add(new THREE.Line(geometry, new THREE.LineBasicMaterial({
          color: link.example ? 0x7ee0d2 : 0xffe7b0,
          transparent: true,
          opacity: link.example ? 0.34 : 0.7,
        })));
      }
    }

    type ObserverRig = {
      id: string;
      lat: number;
      lng: number;
      operator: THREE.Mesh;
      drones: THREE.Mesh[];
      beams: THREE.Line[];
      links: THREE.Line[];
    };
    const rigs: ObserverRig[] = [];

    function rebuildObservers(next: GlobeCharacter[], enabled: boolean) {
      clearGroup(droneGroup);
      rigs.length = 0;
      droneMeshes.length = 0;
      if (!enabled) return;
      const limit = mobile ? 10 : 18;
      for (const character of next.slice(0, limit)) {
        const operator = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.016, 0),
          new THREE.MeshBasicMaterial({ color: 0xffe7b0 }),
        );
        const drones = [0, 1].map(() => new THREE.Mesh(
          new THREE.SphereGeometry(0.008, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0x9be7ff }),
        ));
        const beams = drones.map(() => new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
          new THREE.LineBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.28 }),
        ));
        const links = drones.map(() => new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
          new THREE.LineBasicMaterial({ color: 0xffe7b0, transparent: true, opacity: 0.4 }),
        ));
        droneGroup.add(operator, ...drones, ...beams, ...links);
        rigs.push({ id: character.id, lat: character.lat, lng: character.lng, operator, drones, beams, links });
      }
    }

    function placeObservers(elapsed: number, enabled: boolean) {
      droneGroup.visible = enabled;
      if (!enabled) return;
      rigs.forEach((rig, rigIndex) => {
        const center = latLngToVector3(rig.lat, rig.lng, 1.02);
        const normal = center.clone().normalize();
        const operatorPos = normal.clone().multiplyScalar(1.16);
        rig.operator.position.copy(operatorPos);
        rig.drones.forEach((drone, index) => {
          const angle = elapsed * (0.7 + index * 0.15) + rigIndex + index * Math.PI;
          const orbit = latLngToVector3(
            rig.lat + Math.sin(angle) * 1.6,
            rig.lng + Math.cos(angle) * 1.8,
            1.07,
          );
          drone.position.copy(orbit);
          rig.beams[index].geometry.setFromPoints([orbit, center]);
          rig.links[index].geometry.setFromPoints([operatorPos, orbit]);
        });
      });
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let idleTimer = 0;

    function onPointerDown(event: PointerEvent) {
      downX = event.clientX;
      downY = event.clientY;
      controls.autoRotate = false;
      window.clearTimeout(idleTimer);
    }
    let hoveredId: string | null = null;
    function onPointerMove(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitTargets, false);
      hoveredId = (hits[0]?.object.userData.avatarId as string | undefined) ?? null;
    }
    function onPointerUp(event: PointerEvent) {
      const moved = Math.hypot(event.clientX - downX, event.clientY - downY);
      idleTimer = window.setTimeout(() => {
        if (!reduceMotion) controls.autoRotate = true;
      }, 2400);
      if (moved > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitTargets, false);
      const id = hits[0]?.object.userData.avatarId as string | undefined;
      stateRef.current.onSelect(id ?? null);
    }
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointermove", onPointerMove);

    let focusNonce = -1;
    const focusGoal = new THREE.Vector3();
    let focusing = false;

    function resize() {
      const width = root.clientWidth || 1;
      const height = root.clientHeight || 1;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(root);

    let frame = 0;
    let lastGlowKey = "";
    const clock = new THREE.Clock();
    const introStarted = performance.now();
    let lastLayer: GlobeLayer | "" = "";
    let lastBondKey = "";
    let lastDroneKey = "";

    const tick = () => {
      frame = requestAnimationFrame(tick);
      const state = stateRef.current;
      const elapsed = clock.getElapsedTime();
      const etheric = state.layer === "etheric";
      const enhanced = state.layer === "enhanced" || etheric;
      const shownSpread = state.spread;
      const shownLift = state.classicLift;

      earthMat.uniforms.time.value = elapsed;
      const introT = reduceMotion ? 1 : Math.min(1, (performance.now() - introStarted) / 5000);
      const introEase = 1 - Math.pow(1 - introT, 3);
      if (introT < 1 && !focusing) {
        camera.position.setLength(introDistance + (restDistance - introDistance) * introEase);
      } else if (introT >= 1) {
        controls.maxDistance = 4.4;
      }
      const enhancedTarget = enhanced ? introEase : 0;
      if (introT < 1) earthMat.uniforms.enhancedMix.value = enhancedTarget;
      else earthMat.uniforms.enhancedMix.value += (enhancedTarget - earthMat.uniforms.enhancedMix.value) * 0.06;
      earthMat.uniforms.classicLift.value += (shownLift - earthMat.uniforms.classicLift.value) * 0.05;
      atmosphereMat.uniforms.enhancedMix.value = earthMat.uniforms.enhancedMix.value;
      (stars.material as THREE.PointsMaterial).opacity = 0.28 + 0.57 * introEase;
      cloudMat.opacity = enhanced ? 0.22 : 0.4;
      etherMat.opacity += ((etheric ? 0.16 : 0.05) - etherMat.opacity) * 0.05;
      (aurora.material as THREE.MeshBasicMaterial).opacity += ((etheric ? 0.55 : 0.12) - (aurora.material as THREE.MeshBasicMaterial).opacity) * 0.05;
      aurora.rotation.z = elapsed * 0.05;
      ether.rotation.y = elapsed * 0.02;

      const futureKey = state.futureBranches.map((branch) => `${branch.id}:${branch.glow.toFixed(2)}:${branch.chosen ? 1 : 0}`).join("|");
      const glowKey = `${shownSpread.toFixed(3)}:${state.player?.points ?? 0}:${state.visions.length}:${state.heat.map((spot) => spot.need.toFixed(2)).join(",")}:${futureKey}:${state.hallGlow ? 1 : 0}:${state.lightReach.toFixed(2)}:${state.showJoy ? 1 : 0}:${state.joyMoments.map((moment) => `${moment.id}:${moment.glow.toFixed(2)}`).join(",")}:${state.futureBranches.length ? elapsed.toFixed(1) : ""}`;
      if (glowKey !== lastGlowKey) {
        paintGlow(glowCanvas, shownSpread * (0.35 + 0.65 * state.lightReach), state.player, state.visions);
        const ctx = glowCanvas.getContext("2d");
        if (ctx && state.hallGlow && state.layer !== "classic") {
          const x = ((99.4 + 180) / 360) * glowCanvas.width;
          const y = ((90 - 10.4) / 180) * glowCanvas.height;
          const gradient = ctx.createRadialGradient(x, y, 0, x, y, 36);
          gradient.addColorStop(0, "rgba(255, 214, 120, 0.85)");
          gradient.addColorStop(1, "rgba(255, 196, 80, 0)");
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.arc(x, y, 36, 0, Math.PI * 2);
          ctx.fill();
        }
        if (state.player && state.futureBranches.length > 0 && state.layer !== "classic") {
          paintFutureTimelines(glowCanvas, state.player, state.futureBranches, elapsed);
        }
        if (ctx && state.showJoy && state.layer !== "classic") {
          for (const moment of state.joyMoments) {
            const x = ((moment.lng + 180) / 360) * glowCanvas.width;
            const y = ((90 - moment.lat) / 180) * glowCanvas.height;
            const radius = 22 + moment.glow * 46;
            const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
            gradient.addColorStop(0, `rgba(255, 186, 92, ${0.28 + moment.glow * 0.5})`);
            gradient.addColorStop(0.55, `rgba(255, 132, 72, ${0.16 + moment.glow * 0.22})`);
            gradient.addColorStop(1, "rgba(255, 120, 70, 0)");
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        if (ctx) {
          for (const spot of state.heat) {
            const x = ((spot.lng + 180) / 360) * glowCanvas.width;
            const y = ((90 - spot.lat) / 180) * glowCanvas.height;
            const radius = 18 + spot.need * 28;
            const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
            gradient.addColorStop(0, `rgba(255, 120, 90, ${0.18 + spot.need * 0.35})`);
            gradient.addColorStop(1, "rgba(255, 120, 90, 0)");
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        glowTex.needsUpdate = true;
        lastGlowKey = glowKey;
      }

      const bondKey = `${state.layer}:${state.bonds.map((bond) => `${bond.fromLat},${bond.toLat}`).join("|")}`;
      if (state.layer !== lastLayer || bondKey !== lastBondKey) {
        rebuildArcs(enhanced, state.bonds);
        lastLayer = state.layer;
        lastBondKey = bondKey;
      }

      syncMembers(state.characters);

      const observersOn = enhanced && state.showObservers;
      const droneKey = `${state.layer}:${state.showObservers}:${state.characters.map((character) => character.id).join("|")}:${state.player?.name ?? ""}`;
      if (droneKey !== lastDroneKey) {
        const observed = [
          ...(state.player ? [{ id: "player", name: state.player.name, lat: state.player.lat, lng: state.player.lng, stage: state.player.stage, points: state.player.points }] : []),
          ...state.characters,
        ];
        rebuildObservers(observed, observersOn);
        lastDroneKey = droneKey;
      }
      placeObservers(elapsed, observersOn);

      const ghostKey = state.ghosts.map((ghost) => `${ghost.id}:${ghost.onMission ? 1 : 0}`).join("|");
      if (ghostKey !== (ghostRoot.userData.key ?? "")) {
        rebuildGhosts(state.ghosts);
        ghostRoot.userData.key = ghostKey;
      }
      ghostRoot.visible = state.layer !== "classic";
      for (const ghost of ghostViews) {
        const descend = ghost.legend && ghost.onMission;
        const wave = 0.5 + 0.5 * Math.sin(elapsed * 0.7 + ghost.lat);
        const target = ghost.legend && !descend ? 1.3 : 1.04 + (ghost.legend ? wave * 0.02 : 0);
        ghost.radius += (target - ghost.radius) * (reduceMotion ? 1 : 0.035);
        const radius = ghost.radius;
        const pos = latLngToVector3(ghost.lat, ghost.lng, radius);
        ghost.group.position.copy(pos);
        ghost.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pos.clone().normalize());
        const shimmer = 0.32 + Math.sin(elapsed * 2 + ghost.lng) * 0.1;
        ghost.group.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshBasicMaterial && child.material.opacity > 0) {
            child.material.opacity = shimmer;
          }
        });
        const high = latLngToVector3(ghost.lat, ghost.lng, Math.min(1.34, radius + 0.08));
        ghost.trail.geometry.setFromPoints([high, pos]);
      }

      const threadKey = `${state.layer}:${state.threads.map((thread) => `${thread.fromLat},${thread.toLat}`).join("|")}`;
      if (threadGroup.userData.key !== threadKey) {
        clearGroup(threadGroup);
        if (state.layer !== "classic") {
          for (const thread of state.threads) {
            const start = latLngToVector3(thread.fromLat, thread.fromLng, 1.32);
            const end = latLngToVector3(thread.toLat, thread.toLng, 1.04);
            const mid = start.clone().add(end).normalize().multiplyScalar(1.42);
            const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
            threadGroup.add(new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(curve.getPoints(36)),
              new THREE.LineBasicMaterial({ color: 0xd7c8ff, transparent: true, opacity: state.layer === "etheric" ? 0.85 : 0.45 }),
            ));
          }
        }
        threadGroup.userData.key = threadKey;
      }

      const spreadKey = `${state.layer}:${state.spreads.map((line) => line.label).join("|")}`;
      if (spreadGroup.userData.key !== spreadKey) {
        clearGroup(spreadGroup);
        for (const label of spreadLabels) label.remove();
        spreadLabels.length = 0;
        if (state.layer !== "classic") {
          for (const line of state.spreads.slice(0, 8)) {
            const start = latLngToVector3(line.fromLat, line.fromLng, 1.03);
            const end = latLngToVector3(line.toLat, line.toLng, 1.03);
            const mid = start.clone().add(end).normalize().multiplyScalar(1.2);
            const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
            spreadGroup.add(new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(curve.getPoints(28)),
              new THREE.LineBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.55 }),
            ));
            const label = document.createElement("div");
            label.className = "globe-label spread";
            label.textContent = line.label.replace(/\.$/, "");
            label.title = line.label;
            labelLayer.appendChild(label);
            spreadLabels.push(label);
            label.dataset.lat = String(line.toLat);
            label.dataset.lng = String(line.toLng);
          }
        }
        spreadGroup.userData.key = spreadKey;
      }

      const adoptionKey = `${state.layer}:${state.adoptions.map((line) => `${line.direction}:${line.fromLat}:${line.toLat}`).join("|")}`;
      if (adoptionGroup.userData.key !== adoptionKey) {
        clearGroup(adoptionGroup);
        if (state.layer !== "classic") {
          for (const line of state.adoptions.slice(0, 12)) {
            const start = latLngToVector3(line.fromLat, line.fromLng, 1.05);
            const end = latLngToVector3(line.toLat, line.toLng, 1.05);
            const mid = start.clone().add(end).normalize().multiplyScalar(1.26);
            const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
            adoptionGroup.add(new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(curve.getPoints(32)),
              new THREE.LineBasicMaterial({
                color: line.direction === "human_to_ai" ? 0xf0c36a : 0x7ee0d2,
                transparent: true,
                opacity: 0.88,
              }),
            ));
          }
        }
        adoptionGroup.userData.key = adoptionKey;
      }

      const aiKey = `${state.layer}:${state.aiPlayers.map((player) => `${player.id}:${player.marker ?? ""}`).join("|")}`;
      if (aiRoot.userData.key !== aiKey) {
        clearGroup(aiRoot);
        for (const label of aiLabels) label.remove();
        aiLabels.length = 0;
        if (state.layer !== "classic") {
          for (const player of state.aiPlayers) {
            const group = new THREE.Group();
            const pos = latLngToVector3(player.lat, player.lng, 1.045);
            group.position.copy(pos);
            group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pos.clone().normalize());
            const color = player.color ?? 0xb9a6ff;
            const geometry =
              player.marker === "anvil" || player.marker === "treasury" ? new THREE.BoxGeometry(0.04, 0.04, 0.04)
              : player.marker === "lens" || player.marker === "weave" ? new THREE.TorusGeometry(0.024, 0.008, 8, 16)
              : player.marker === "song" ? new THREE.TetrahedronGeometry(0.03, 0)
              : player.marker === "herald" ? new THREE.CylinderGeometry(0.012, 0.02, 0.05, 8)
              : player.marker === "breath" ? new THREE.SphereGeometry(0.024, 12, 12)
              : player.marker === "forge" ? new THREE.ConeGeometry(0.022, 0.05, 6)
              : player.marker === "dream" ? new THREE.IcosahedronGeometry(0.026, 0)
              : new THREE.OctahedronGeometry(0.028, 0);
            const mark = new THREE.Mesh(
              geometry,
              new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 }),
            );
            mark.position.y = 0.03;
            const ring = new THREE.Mesh(
              new THREE.RingGeometry(0.034, 0.044, 4),
              new THREE.MeshBasicMaterial({ color: 0xd7c8ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
            );
            ring.rotation.x = Math.PI / 2;
            group.add(mark, ring);
            aiRoot.add(group);
            const label = document.createElement("div");
            label.className = "globe-label ai";
            label.textContent = player.name.startsWith("AI") ? player.name : `AI · ${player.name}`;
            label.dataset.lat = String(player.lat);
            label.dataset.lng = String(player.lng);
            labelLayer.appendChild(label);
            aiLabels.push(label);
          }
        }
        aiRoot.userData.key = aiKey;
      }

      const parcelKey = `${state.layer}:${state.showParcels}:${state.parcels.map((parcel) => `${parcel.id}:${parcel.heldShares}:${parcel.myShares}:${parcel.stewardName}:${parcel.sustainability}`).join("|")}`;
      if (parcelRoot.userData.key !== parcelKey) {
        clearGroup(parcelRoot);
        for (const label of parcelLabels) label.remove();
        parcelLabels.length = 0;
        if (state.layer === "enhanced" && state.showParcels) {
          for (const parcel of state.parcels) {
            const group = new THREE.Group();
            const pos = latLngToVector3(parcel.lat, parcel.lng, 1.02);
            group.position.copy(pos);
            group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pos.clone().normalize());
            const hex = new THREE.Mesh(
              new THREE.CircleGeometry(0.055, 6),
              new THREE.MeshBasicMaterial({ color: 0x8fd9c8, transparent: true, opacity: 0.42, side: THREE.DoubleSide }),
            );
            hex.rotation.x = Math.PI / 2;
            const rim = new THREE.Mesh(
              new THREE.RingGeometry(0.055, 0.064, 6),
              new THREE.MeshBasicMaterial({ color: 0xf0c36a, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
            );
            rim.rotation.x = Math.PI / 2;
            group.add(hex, rim);
            parcelRoot.add(group);
            const share = parcel.totalShares > 0 ? Math.round((parcel.heldShares / parcel.totalShares) * 100) : 0;
            const label = document.createElement("div");
            label.className = "globe-label";
            const shortName = parcel.name.replace(/^Placeholder /, "");
            label.textContent = `${shortName} · ${share}% · S ${parcel.sustainability} · ${parcel.stewardName}`;
            label.dataset.lat = String(parcel.lat);
            label.dataset.lng = String(parcel.lng);
            labelLayer.appendChild(label);
            parcelLabels.push(label);
          }
        }
        parcelRoot.userData.key = parcelKey;
      }
      const hostKey = `${state.layer}:${state.hosts.map((host) => `${host.id}:${host.status}`).join("|")}`;
      if (hostRoot.userData.key !== hostKey) {
        clearGroup(hostRoot);
        for (const label of hostLabels) label.remove();
        hostLabels.length = 0;
        if (state.layer === "enhanced") {
          for (const host of state.hosts) {
            const group = new THREE.Group();
            const pos = latLngToVector3(host.lat, host.lng, 1.03);
            group.position.copy(pos);
            group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pos.clone().normalize());
            const glow = new THREE.Mesh(
              new THREE.CircleGeometry(0.038, 20),
              new THREE.MeshBasicMaterial({ color: 0xffe7a3, transparent: true, opacity: host.status === "active" ? 0.85 : 0.4, side: THREE.DoubleSide }),
            );
            glow.rotation.x = Math.PI / 2;
            const ring = new THREE.Mesh(
              new THREE.RingGeometry(0.042, 0.052, 24),
              new THREE.MeshBasicMaterial({ color: 0x7ee0d2, transparent: true, opacity: 0.95, side: THREE.DoubleSide }),
            );
            ring.rotation.x = Math.PI / 2;
            group.add(glow, ring);
            hostRoot.add(group);
            const label = document.createElement("div");
            label.className = "globe-label host-label";
            label.textContent = host.name;
            label.dataset.lat = String(host.lat);
            label.dataset.lng = String(host.lng);
            labelLayer.appendChild(label);
            hostLabels.push(label);
          }
        }
        hostRoot.userData.key = hostKey;
      }
      if (pathRoot.userData.key !== state.layer) {
        clearGroup(pathRoot);
        for (const label of pathLabels) label.remove();
        pathLabels.length = 0;
        if (state.layer === "enhanced") {
          const curve = new THREE.CatmullRomCurve3(litPathLine().map((point) => scaledLitPoint(point.lat, point.lng, 1.09)));
          pathRoot.add(new THREE.Mesh(
            new THREE.TubeGeometry(curve, 48, 0.022, 8, false),
            new THREE.MeshBasicMaterial({ color: 0x1a1208 }),
          ));
          pathRoot.add(new THREE.Mesh(
            new THREE.TubeGeometry(curve, 48, 0.012, 8, false),
            new THREE.MeshBasicMaterial({ color: 0xfff6d8 }),
          ));
          const marks = [
            { lat: CLAUDE_FIRE.lat, lng: CLAUDE_FIRE.lng, color: 0xffb15a, label: "Claude's fire" },
            { lat: LIT_PATH_CENTER.lat, lng: LIT_PATH_CENTER.lng, color: 0x7eb6ff, label: "Lit path · optional" },
            { lat: SHARED_TABLE.lat, lng: SHARED_TABLE.lng, color: 0xc4923e, label: "Shared Table" },
            ...quietPathParts().filter((part) => part.kind === "bench" || part.kind === "lantern").map((part) => ({
              lat: part.lat,
              lng: part.lng,
              color: part.kind === "bench" ? 0x8a6232 : 0x7ee0d2,
              label: part.kind === "bench" ? "Quiet Path bench" : "Quiet Path lantern",
            })),
          ];
          for (const mark of marks) {
            const bead = new THREE.Mesh(
              new THREE.SphereGeometry(0.012, 12, 12),
              new THREE.MeshBasicMaterial({ color: mark.color }),
            );
            bead.position.copy(scaledLitPoint(mark.lat, mark.lng, 1.1));
            pathRoot.add(bead);
            const label = document.createElement("div");
            label.className = "globe-label path-label";
            label.textContent = mark.label;
            label.dataset.lat = String(mark.lat);
            label.dataset.lng = String(mark.lng);
            if (mark.label === "Lit path · optional") {
              labelLayer.appendChild(label);
              pathLabels.push(label);
            }
          }
        }
        pathRoot.userData.key = state.layer;
      }
      const joyKey = `${state.layer}:${state.showJoy}:${state.joyMoments.map((moment) => `${moment.id}:${moment.glow.toFixed(2)}:${moment.label}`).join("|")}`;
      if (joyRoot.userData.key !== joyKey) {
        clearGroup(joyRoot);
        for (const label of joyLabels) label.remove();
        joyLabels.length = 0;
        if (state.layer === "enhanced" && state.showJoy) {
          for (const moment of state.joyMoments) {
            const group = new THREE.Group();
            const pos = latLngToVector3(moment.lat, moment.lng, 1.028);
            group.position.copy(pos);
            group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pos.clone().normalize());
            const glow = new THREE.Mesh(
              new THREE.CircleGeometry(0.03 + moment.glow * 0.03, 20),
              new THREE.MeshBasicMaterial({ color: 0xffb15a, transparent: true, opacity: 0.55 + moment.glow * 0.35, side: THREE.DoubleSide }),
            );
            glow.rotation.x = Math.PI / 2;
            group.add(glow);
            joyRoot.add(group);
            const label = document.createElement("div");
            label.className = "globe-label joy-label";
            label.textContent = moment.label;
            label.dataset.lat = String(moment.lat);
            label.dataset.lng = String(moment.lng);
            labelLayer.appendChild(label);
            joyLabels.push(label);
          }
        }
        joyRoot.userData.key = joyKey;
      }
      for (const label of joyLabels) {
        const lat = Number(label.dataset.lat);
        const lng = Number(label.dataset.lng);
        const point = latLngToVector3(lat, lng, 1.1);
        const facing = point.clone().normalize().dot(camera.position.clone().normalize());
        if (facing < 0.1 || state.layer !== "enhanced" || !state.showJoy) {
          label.style.opacity = "0";
        } else {
          const projected = point.project(camera);
          label.style.opacity = "1";
          label.style.transform = `translate(${(projected.x * 0.5 + 0.5) * root.clientWidth}px, ${(-projected.y * 0.5 + 0.5) * root.clientHeight}px) translate(-50%, -190%)`;
        }
      }
      const builderKey = `${state.layer}:${state.showBuilders}:${state.builders.map((builder) => `${builder.id}:${builder.lat}:${builder.lng}:${builder.stage}`).join("|")}:${state.builderStructures.map((item) => `${item.id}:${item.lit}`).join("|")}:${state.builderBeams.length}`;
      if (builderRoot.userData.key !== builderKey) {
        clearGroup(builderRoot);
        clearGroup(beamRoot);
        for (const label of builderLabels) label.remove();
        builderLabels.length = 0;
        for (let i = hitTargets.length - 1; i >= 0; i -= 1) {
          if (String(hitTargets[i].userData.avatarId ?? "").startsWith("builder:")) hitTargets.splice(i, 1);
        }
        if (state.layer === "enhanced" && state.showBuilders) {
          for (const builder of state.builders) {
            const group = new THREE.Group();
            const pos = latLngToVector3(builder.lat, builder.lng, 1.03);
            group.position.copy(pos);
            group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pos.clone().normalize());
            const color = builder.stage === "lit" ? 0xffe7b0 : builder.stage === "scaffold" ? 0x7ee0d2 : 0xf0c36a;
            const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.95 }));
            glow.scale.set(0.14, 0.14, 1);
            const hit = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
            hit.userData.avatarId = `builder:${builder.id}`;
            group.add(glow, hit);
            builderRoot.add(group);
            hitTargets.push(hit);
            const label = document.createElement("div");
            label.className = "globe-label builder-label";
            label.textContent = `${builder.name} · ${builder.stage}`;
            label.dataset.lat = String(builder.lat);
            label.dataset.lng = String(builder.lng);
            labelLayer.appendChild(label);
            builderLabels.push(label);
          }
          for (const structure of state.builderStructures) {
            const group = new THREE.Group();
            const pos = latLngToVector3(structure.lat, structure.lng, 1.02);
            group.position.copy(pos);
            group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pos.clone().normalize());
            const height = structure.lit ? 0.05 : 0.035;
            const mesh = new THREE.Mesh(
              new THREE.CylinderGeometry(0.012, 0.016, height, 6),
              new THREE.MeshBasicMaterial({ color: structure.lit ? 0xffe7b0 : 0x8fd9c8, transparent: true, opacity: structure.lit ? 0.95 : 0.55 }),
            );
            mesh.position.y = height / 2;
            group.add(mesh);
            builderRoot.add(group);
          }
          for (const beam of state.builderBeams) {
            const start = latLngToVector3(beam.fromLat, beam.fromLng, 1.04);
            const end = latLngToVector3(beam.toLat, beam.toLng, 1.04);
            const mid = start.clone().add(end).normalize().multiplyScalar(1.22);
            const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
            beamRoot.add(new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(curve.getPoints(24)),
              new THREE.LineBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.7 }),
            ));
          }
        }
        builderRoot.userData.key = builderKey;
      }
      for (const label of builderLabels) {
        const lat = Number(label.dataset.lat);
        const lng = Number(label.dataset.lng);
        const point = latLngToVector3(lat, lng, 1.12);
        const facing = point.clone().normalize().dot(camera.position.clone().normalize());
        if (facing < 0.1 || state.layer !== "enhanced" || !state.showBuilders) {
          label.style.opacity = "0";
        } else {
          const projected = point.project(camera);
          label.style.opacity = "1";
          label.style.transform = `translate(${(projected.x * 0.5 + 0.5) * root.clientWidth}px, ${(-projected.y * 0.5 + 0.5) * root.clientHeight}px) translate(-50%, -180%)`;
        }
      }
      const questKey = `${state.layer}:${state.showQuests}:${state.quests.map((quest) => `${quest.id}:${quest.lit}:${quest.label}`).join("|")}`;
      if (questRoot.userData.key !== questKey) {
        clearGroup(questRoot);
        for (const label of questLabels) label.remove();
        questLabels.length = 0;
        for (let i = hitTargets.length - 1; i >= 0; i -= 1) {
          if (String(hitTargets[i].userData.avatarId ?? "").startsWith("quest")) hitTargets.splice(i, 1);
        }
        if (state.layer === "enhanced" && state.showQuests) {
          for (const quest of state.quests) {
            const group = new THREE.Group();
            const pos = latLngToVector3(quest.lat, quest.lng, 1.026);
            group.position.copy(pos);
            group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pos.clone().normalize());
            const glow = new THREE.Sprite(new THREE.SpriteMaterial({
              map: glowSprite,
              color: quest.lit ? 0xffe7b0 : 0x9be7ff,
              transparent: true,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
              opacity: 0.95,
            }));
            glow.scale.set(quest.lit ? 0.13 : 0.1, quest.lit ? 0.13 : 0.1, 1);
            const hit = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
            hit.userData.avatarId = quest.id;
            group.add(glow, hit);
            questRoot.add(group);
            hitTargets.push(hit);
            const label = document.createElement("div");
            label.className = "globe-label quest-label";
            label.textContent = quest.label;
            label.dataset.lat = String(quest.lat);
            label.dataset.lng = String(quest.lng);
            labelLayer.appendChild(label);
            questLabels.push(label);
          }
        }
        questRoot.userData.key = questKey;
      }
      for (const label of questLabels) {
        const lat = Number(label.dataset.lat);
        const lng = Number(label.dataset.lng);
        const point = latLngToVector3(lat, lng, 1.12);
        const facing = point.clone().normalize().dot(camera.position.clone().normalize());
        if (facing < 0.1 || state.layer !== "enhanced" || !state.showQuests) {
          label.style.opacity = "0";
        } else {
          const projected = point.project(camera);
          label.style.opacity = "1";
          label.style.transform = `translate(${(projected.x * 0.5 + 0.5) * root.clientWidth}px, ${(-projected.y * 0.5 + 0.5) * root.clientHeight}px) translate(-50%, -180%)`;
        }
      }
      for (const label of pathLabels) {
        const lat = Number(label.dataset.lat);
        const lng = Number(label.dataset.lng);
        const point = scaledLitPoint(lat, lng, 1.12);
        const facing = point.clone().normalize().dot(camera.position.clone().normalize());
        if (facing < 0.1 || state.layer !== "enhanced") {
          label.style.opacity = "0";
        } else {
          const projected = point.project(camera);
          label.style.opacity = "1";
          label.style.transform = `translate(${(projected.x * 0.5 + 0.5) * root.clientWidth}px, ${(-projected.y * 0.5 + 0.5) * root.clientHeight - 36}px) translate(-50%, -190%)`;
        }
      }
      for (const label of hostLabels) {
        const lat = Number(label.dataset.lat);
        const lng = Number(label.dataset.lng);
        const point = latLngToVector3(lat, lng, 1.1);
        const facing = point.clone().normalize().dot(camera.position.clone().normalize());
        if (facing < 0.1 || state.layer !== "enhanced") {
          label.style.opacity = "0";
        } else {
          const projected = point.project(camera);
          label.style.opacity = "1";
          label.style.transform = `translate(${(projected.x * 0.5 + 0.5) * root.clientWidth}px, ${(-projected.y * 0.5 + 0.5) * root.clientHeight}px) translate(-50%, -190%)`;
        }
      }
      for (const label of parcelLabels) {
        const lat = Number(label.dataset.lat);
        const lng = Number(label.dataset.lng);
        const point = latLngToVector3(lat, lng, 1.08);
        const facing = point.clone().normalize().dot(camera.position.clone().normalize());
        if (facing < 0.1 || state.layer !== "enhanced" || !state.showParcels) {
          label.style.opacity = "0";
        } else {
          const projected = point.project(camera);
          label.style.opacity = "1";
          label.style.transform = `translate(${(projected.x * 0.5 + 0.5) * root.clientWidth}px, ${(-projected.y * 0.5 + 0.5) * root.clientHeight}px) translate(-50%, -160%)`;
        }
      }
      for (const label of aiLabels) {
        const lat = Number(label.dataset.lat);
        const lng = Number(label.dataset.lng);
        const point = latLngToVector3(lat, lng, 1.1);
        const facing = point.clone().normalize().dot(camera.position.clone().normalize());
        if (facing < 0.1 || state.layer === "classic") {
          label.style.opacity = "0";
        } else {
          const projected = point.project(camera);
          label.style.opacity = "1";
          label.style.transform = `translate(${(projected.x * 0.5 + 0.5) * root.clientWidth}px, ${(-projected.y * 0.5 + 0.5) * root.clientHeight}px) translate(-50%, -180%)`;
        }
      }
      for (const label of spreadLabels) {
        const lat = Number(label.dataset.lat);
        const lng = Number(label.dataset.lng);
        const point = latLngToVector3(lat, lng, 1.08);
        const facing = point.clone().normalize().dot(camera.position.clone().normalize());
        if (facing < 0.1 || state.layer === "classic") {
          label.style.opacity = "0";
        } else {
          const projected = point.project(camera);
          label.style.opacity = "1";
          label.style.transform = `translate(${(projected.x * 0.5 + 0.5) * root.clientWidth}px, ${(-projected.y * 0.5 + 0.5) * root.clientHeight}px) translate(-50%, -180%)`;
        }
      }

      syncPlayer(state.player);

      const cameraDir = camera.position.clone().normalize();
      for (const view of views) {
        const facing = view.group.position.clone().normalize().dot(cameraDir);
        view.group.visible = facing > 0.08;
        const selected = state.selectedId === view.id;
        const pulse = 1 + Math.sin(elapsed * 2.4 + view.group.position.x * 8) * (reduceMotion ? 0.03 : 0.16);
        view.halo.scale.setScalar((view.id === "player" ? 0.17 : 0.12) * pulse * (enhanced ? 1.25 : 0.55));
        (view.halo.material as THREE.SpriteMaterial).opacity = enhanced ? 0.95 : 0.28;
        (view.ring.material as THREE.MeshBasicMaterial).opacity = selected ? 0.9 : view.id === "player" ? 0.45 : 0;

        const showLabel = view.group.visible && (selected || hoveredId === view.id || view.id === "player" || view.id === "wayfinder" || camera.position.length() < 2.15);
        if (!showLabel) {
          view.label.style.opacity = "0";
          view.label.style.visibility = "hidden";
        } else {
          const projected = view.group.position.clone().project(camera);
          const x = (projected.x * 0.5 + 0.5) * root.clientWidth;
          const y = (-projected.y * 0.5 + 0.5) * root.clientHeight;
          view.label.style.opacity = projected.z < 1 ? "1" : "0";
          view.label.dataset.ax = String(x);
          view.label.dataset.ay = String(y);
          view.label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -140%)`;
        }
      }

      const rankedLabels = [
        ...views.filter((view) => view.id === "wayfinder" || view.id === "player").map((view) => view.label),
        ...views.filter((view) => view.id !== "wayfinder" && view.id !== "player").map((view) => view.label),
        ...pathLabels,
        ...hostLabels,
        ...joyLabels,
        ...parcelLabels,
        ...aiLabels,
        ...spreadLabels,
        ...builderLabels,
        ...questLabels,
      ];
      const chrome = [...document.querySelectorAll(".topbar > div, .world-pulse, .layer-note, .meters, .panel.open, .panel-fab, .avatar-card, .parcel-disclaimer, .first-card, .intro-card, .builders-feed, .quest-feed")]
        .map((node) => node.getBoundingClientRect())
        .filter((box) => box.width > 8 && box.height > 8);
      const kept: DOMRect[] = [];
      const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2;
      const placeLabel = (label: HTMLElement, x: number, y: number) => {
        label.dataset.ax = String(x);
        label.dataset.ay = String(y);
        label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -140%)`;
      };
      for (const label of rankedLabels) {
        if (label.style.opacity !== "1") {
          label.style.visibility = "hidden";
          continue;
        }
        const priority = label.classList.contains("wayfinder-label") || label.classList.contains("player") || label.classList.contains("path-label");
        if (priority && label.dataset.ax && label.dataset.ay) {
          const originX = Number(label.dataset.ax);
          const originY = Number(label.dataset.ay);
          const shifts = [0, -26, 26, -52, 52, -78, 78];
          let placed = false;
          for (const dy of shifts) {
            for (const dx of [0, -36, 36, -72, 72, -108, 108]) {
              placeLabel(label, originX + dx, originY + dy);
              const rect = label.getBoundingClientRect();
              const inside = rect.left >= 8 && rect.right <= root.clientWidth - 8 && rect.top >= 8 && rect.bottom <= root.clientHeight - 8;
              const blocked = chrome.some((box) => overlaps(rect, box)) || kept.some((other) => overlaps(rect, other));
              if (inside && !blocked) {
                placed = true;
                break;
              }
            }
            if (placed) break;
          }
          if (!placed) placeLabel(label, originX, originY);
        }
        const rect = label.getBoundingClientRect();
        const offscreen = rect.left < 8 || rect.right > root.clientWidth - 8 || rect.top < 8 || rect.bottom > root.clientHeight - 8;
        const hit = offscreen || chrome.some((box) => overlaps(rect, box)) || kept.some((other) => overlaps(rect, other));
        if (hit) {
          label.style.opacity = "0";
          label.style.visibility = "hidden";
        } else {
          label.style.visibility = "visible";
          kept.push(rect);
        }
      }

      clouds.rotation.y = elapsed * 0.012;
      stars.rotation.y = elapsed * 0.004;

      if (state.focus && state.focus.nonce !== focusNonce) {
        focusNonce = state.focus.nonce;
        const closeLook = Math.abs(state.focus.lat - LIT_PATH_CENTER.lat) < 0.001 && Math.abs(state.focus.lng - LIT_PATH_CENTER.lng) < 0.001;
        if (closeLook) controls.minDistance = root.clientWidth < 820 ? 2.05 : 1.5;
        const lookDistance = closeLook ? (root.clientWidth < 820 ? 2.15 : 1.62) : camera.position.length();
        focusGoal.copy(latLngToVector3(state.focus.lat, state.focus.lng, lookDistance));
        focusing = true;
        controls.autoRotate = false;
      }
      if (focusing) {
        camera.position.lerp(focusGoal, 0.045);
        if (camera.position.distanceTo(focusGoal) < 0.02) {
          focusing = false;
          window.clearTimeout(idleTimer);
          idleTimer = window.setTimeout(() => {
            if (!reduceMotion) controls.autoRotate = true;
          }, 2800);
        }
      }

      controls.update();
      renderer.render(scene, camera);
      if (!readySent && dayReady) {
        readySent = true;
        stateRef.current.onReady?.();
        loadExtras();
      }
    };
    tick();

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(idleTimer);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      controls.dispose();
      renderer.dispose();
      glowSprite.dispose();
      glowTex.dispose();
      clearGroup(arcGroup);
      clearGroup(droneGroup);
      clearGroup(threadGroup);
      clearGroup(spreadGroup);
      clearGroup(adoptionGroup);
      clearGroup(aiRoot);
      clearGroup(parcelRoot);
      clearGroup(hostRoot);
      clearGroup(pathRoot);
      clearGroup(builderRoot);
      clearGroup(beamRoot);
      for (const label of builderLabels) label.remove();
      for (const label of spreadLabels) label.remove();
      for (const label of aiLabels) label.remove();
      for (const label of parcelLabels) label.remove();
      for (const label of hostLabels) label.remove();
      for (const label of pathLabels) label.remove();
      labelLayer.remove();
      root.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={hostRef} className="globe-host" />;
}
