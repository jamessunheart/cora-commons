"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { setShoreAmbience } from "@/lib/ambient";
import { LIT_PATH_SENTENCE, litPathLine } from "@/lib/litPath";
import { SHORE_ASSETS, SHORE_CAMERAS, clampToBeach, onBeach, shoreLandmarks, toShore } from "@/lib/shoreRules";

type ShoreJoy = { id: string; lat: number; lng: number; glow: number; label: string };
type ShoreParcel = { id: string; lat: number; lng: number; sustainability: number };
type ShoreBuilder = { id: string; name: string; lat: number; lng: number; stage: string };
type ShoreStructure = { id: string; builderId: string; lat: number; lng: number; lit: boolean; label: string };
type ShoreBuild = { name: string; sustainability: number };

type LabelSpot = { id: string; text: string; object: THREE.Object3D };

const ASSET_FOR: Record<string, string> = {
  path: "path-stone",
  lantern: "lantern",
  crystal: "crystal",
  bench: "bench",
  flower: "flower",
};

const BUILDING = new Set(["claimed", "scaffold", "review"]);

function shoreSpot(lat: number, lng: number, fallback: { x: number; z: number }) {
  const spot = toShore(lat, lng);
  if (onBeach(spot.x, spot.z)) return spot;
  return fallback;
}

export function HostShore({
  joyMoments,
  parcels,
  builders,
  structures,
  builds,
  soundOn,
  shot,
  onClose,
}: {
  joyMoments: ShoreJoy[];
  parcels: ShoreParcel[];
  builders: ShoreBuilder[];
  structures: ShoreStructure[];
  builds: ShoreBuild[];
  soundOn: boolean;
  shot: "desktop" | "phone" | null;
  onClose: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const keys = useRef({ x: 0, z: 0 });
  const live = useRef({ joyMoments, parcels, builders, structures, builds });
  live.current = { joyMoments, parcels, builders, structures, builds };
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const root = hostRef.current;
    if (!root) return;
    const mobile = window.matchMedia("(max-width: 720px)").matches;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf0c9a0);
    scene.fog = new THREE.Fog(0xf0c9a0, 48, 140);
    const camera = new THREE.PerspectiveCamera(shot === "phone" ? 84 : mobile ? 54 : 50, 1, 0.1, 220);
    const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.35 : 1.7));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !mobile;
    root.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xffe2b8, 0x3d6b62, 0.9);
    const sun = new THREE.DirectionalLight(0xffd19a, 1.4);
    sun.position.set(-22, 14, 10);
    sun.castShadow = !mobile;
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd19a }),
    );
    sunDisc.position.set(-18, 10, -28);
    scene.add(hemi, sun, sunDisc);

    const sand = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 36),
      new THREE.MeshStandardMaterial({ color: 0xdcb87a, roughness: 0.94 }),
    );
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(2, 0, 4);
    sand.receiveShadow = true;
    scene.add(sand);

    const pathBed = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 2.2),
      new THREE.MeshStandardMaterial({ color: 0xeddbb3, roughness: 0.9 }),
    );
    pathBed.rotation.x = -Math.PI / 2;
    pathBed.position.set(-1, 0.02, 0.5);
    scene.add(pathBed);

    const waterMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        uniform float uTime;
        varying float vWave;
        void main() {
          vec3 pos = position;
          float wave = sin(pos.x * 0.35 + uTime * 1.2) * 0.035 + sin(pos.y * 0.55 + uTime * 0.8) * 0.02;
          pos.z += wave;
          vWave = wave;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        varying float vWave;
        void main() {
          vec3 shallow = vec3(0.18, 0.56, 0.54);
          vec3 deep = vec3(0.05, 0.24, 0.29);
          gl_FragColor = vec4(mix(deep, shallow, 0.55 + vWave * 2.0), 1.0);
        }
      `,
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(220, 40, 28, 12), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(2, -0.16, -24);
    scene.add(water);

    const draco = new DRACOLoader();
    draco.setDecoderPath("/draco/");
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    const kit = new Map<string, THREE.Object3D>();
    const land = shoreLandmarks();
    const player = { x: land.welcome.x, z: land.welcome.z + 1.6, yaw: 0 };
    const walker = { x: land.fire.x + 3, z: 1.1, goalX: land.table.x - 2, goalZ: 1.1, walking: true, pauseUntil: 0 };
    const labels: LabelSpot[] = [];
    const dressed = new THREE.Group();
    scene.add(dressed);

    let frame = 0;
    let disposed = false;
    let dressKey = "";
    const started = performance.now();

    function place(name: string, x: number, z: number, scale = 1, yaw = 0, y = 0) {
      const source = kit.get(name);
      if (!source) return null;
      const node = source.clone(true);
      node.position.set(x, y, z);
      node.scale.setScalar(scale);
      node.rotation.y = yaw;
      dressed.add(node);
      return node;
    }

    function instance(name: string, spots: [number, number][], lift = 0) {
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
        spots.forEach((spot, index) => {
          dummy.position.set(spot[0], lift, spot[1]);
          dummy.rotation.y = index * 0.65;
          dummy.scale.setScalar(0.92 + (index % 3) * 0.07);
          dummy.updateMatrix();
          batch.setMatrixAt(index, dummy.matrix.clone().multiply(mesh.matrixWorld));
        });
        dressed.add(batch);
      }
    }

    function dress() {
      dressed.clear();
      labels.length = 0;
      instance("palm", [
        [-18, 13.2], [-13, 14.2], [-7, 13.6], [-1, 14.4], [5, 13.8], [11, 14.2], [17, 13.4], [-20, 10.5], [20, 10.8],
      ]);
      instance("fern", [[-12, 13], [-4, 13.4], [4, 13.2], [12, 13], [18, 12.4]], 0.1);
      place("welcome-arch", land.welcome.x, land.welcome.z);
      const fire = place("fire-circle", land.fire.x, land.fire.z, 1.7);
      const table = place("shared-table", land.table.x, land.table.z, 1.55);
      if (fire) labels.push({ id: "fire", text: "Claude's fire", object: fire });
      if (table) labels.push({ id: "table", text: "Shared Table", object: table });
      for (const part of land.path) {
        if (part.kind === "path") continue;
        const asset = ASSET_FOR[part.kind];
        if (asset) place(asset, part.x, part.z, part.kind === "crystal" ? 1 : 0.95, 0, part.kind === "crystal" ? 0 : 0);
      }
      for (const part of land.quiet) {
        const asset = ASSET_FOR[part.kind];
        const node = asset ? place(asset, part.x, part.z, 1.05) : null;
        if (node && part.kind === "bench") labels.push({ id: "quiet", text: "Quiet Path", object: node });
      }
      const line = litPathLine().map((point) => toShore(point.lat, point.lng));
      for (const point of line) place("path-stone", point.x, point.z, 0.78);
      place("dock", 4.4, -7.2, 1, Math.PI / 2);
      place("longtail-boat", 7.2, -10.2, 1, 0.35, 0.02);
      place("bamboo-hut", -8, 11.2);
      place("bamboo-hut", 8, 11.4, 0.92, 0.25);
      place("rock", -11, -5.4);
      place("rock", 14, -5.2, 0.85);
      place("bench", land.welcome.x + 2.4, land.welcome.z + 0.4, 1, -0.4);

      const joy = live.current.joyMoments.slice(0, 6);
      joy.forEach((moment, index) => {
        const spot = shoreSpot(moment.lat, moment.lng, { x: -12 + index * 4.5, z: 6.5 });
        const light = new THREE.Mesh(
          new THREE.SphereGeometry(0.16 + moment.glow * 0.1, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xffc978 }),
        );
        light.position.set(spot.x, 0.85, spot.z);
        dressed.add(light);
      });

      const landscape = [
        ...live.current.parcels.map((parcel) => parcel.sustainability),
        ...live.current.builds.map((build) => build.sustainability),
      ].slice(0, 6);
      landscape.forEach((score, index) => {
        const x = -16 + index * 6;
        if (score >= 60) {
          place("fern", x, 14.2, 1.1, 0, 0.1);
          place("flower", x + 1.2, 13.5);
        } else {
          place("rock", x, 14.1, 0.75);
        }
      });
    }

    const wayfinder = new THREE.Group();
    scene.add(wayfinder);
    const crew: { builder: ShoreBuilder; group: THREE.Group; x: number; z: number; goalX: number; goalZ: number; walking: boolean }[] = [];

    function syncCrew() {
      const visible = live.current.builders.filter((builder) => builder.id !== "grok").slice(0, 4);
      while (crew.length < visible.length) {
        const group = new THREE.Group();
        const tint = [0xe7b15a, 0x7eb6e0, 0xd98aa4, 0x9dcea0][crew.length % 4];
        const body = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.22, 0.7, 3, 6),
          new THREE.MeshStandardMaterial({ color: tint, roughness: 0.72 }),
        );
        body.position.y = 0.7;
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 8, 8),
          new THREE.MeshStandardMaterial({ color: 0xc48a68, roughness: 0.7 }),
        );
        head.position.y = 1.28;
        group.add(body, head);
        scene.add(group);
        crew.push({ builder: visible[crew.length], group, x: -4 + crew.length * 2.4, z: 8.2, goalX: 6, goalZ: 7, walking: false });
      }
      visible.forEach((builder, index) => {
        const member = crew[index];
        member.builder = builder;
        const structure = live.current.structures.find((item) => item.builderId === builder.id);
        const rest = { x: -9 + index * 4.2, z: 7.2 };
        const work = structure
          ? shoreSpot(structure.lat, structure.lng, { x: 4 + index * 3, z: 6.2 })
          : shoreSpot(builder.lat, builder.lng, { x: 2 + index * 3.2, z: 6.4 });
        const building = BUILDING.has(builder.stage);
        member.goalX = building ? work.x : rest.x;
        member.goalZ = building ? work.z : rest.z;
        member.walking = building;
        const existing = labels.find((label) => label.id === builder.id);
        if (existing) existing.text = `${builder.name} · ${building ? "building" : "resting"}`;
        else labels.push({ id: builder.id, text: `${builder.name} · ${building ? "building" : "resting"}`, object: member.group });
      });
    }

    Promise.all(SHORE_ASSETS.map((name) => loader.loadAsync(`/koh/${name}.glb`))).then((files) => {
      if (disposed) return;
      files.forEach((file, index) => kit.set(SHORE_ASSETS[index], file.scene));
      kit.forEach((root) => {
        root.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            const standard = mat as THREE.MeshStandardMaterial;
            const teal = standard.name === "lantern" || (standard.color.g > 0.55 && standard.color.b > 0.45 && standard.color.r < 0.55);
            if (teal) {
              standard.color.set(0x59d1c2);
              standard.emissive.set(0x1f8f84);
              standard.emissiveIntensity = 0.55;
            }
          }
        });
      });
      dress();
      const figure = kit.get("wayfinder");
      if (figure) {
        const body = figure.clone(true);
        body.position.y = 0.18;
        body.scale.setScalar(1.35);
        wayfinder.add(body);
      }
      labels.push({ id: "wayfinder", text: "AI Legend · Wayfinder", object: wayfinder });
      syncCrew();
      setReady(true);
    }).catch(() => {
      if (!disposed) setReady(false);
    });

    function resize() {
      const width = root?.clientWidth || 1;
      const height = root?.clientHeight || 1;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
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
      figure.position.y = Math.sin(time * (walking ? 8 : 2)) * (walking ? 0.04 : 0.02);
    };

    const paintLabels = () => {
      const host = labelRef.current;
      if (!host) return;
      const width = root?.clientWidth || 1;
      const height = root?.clientHeight || 1;
      labels.forEach((label, index) => {
        let node = host.children[index] as HTMLDivElement | undefined;
        if (!node) {
          node = document.createElement("div");
          node.className = "shore-label";
          host.appendChild(node);
        }
        node.textContent = label.text;
        const projected = label.object.position.clone();
        projected.y += 1.7;
        projected.project(camera);
        const x = (projected.x * 0.5 + 0.5) * width;
        const y = (-projected.y * 0.5 + 0.5) * height;
        const visible = projected.z < 1 && x > 8 && x < width - 8 && y > 8 && y < height - 8;
        node.style.transform = `translate(${x}px, ${y - index * 22}px) translate(-50%, -140%)`;
        node.style.opacity = visible ? "1" : "0";
      });
    };

    const tick = () => {
      if (disposed) return;
      frame = requestAnimationFrame(tick);
      const time = (performance.now() - started) / 1000;
      waterMat.uniforms.uTime.value = time;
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
        labels.push({ id: "wayfinder", text: "AI Legend · Wayfinder", object: wayfinder });
      }
      if (kit.size) syncCrew();

      if (!shot) {
        player.x += keys.current.x * 0.09;
        player.z += keys.current.z * 0.09;
        const clamped = clampToBeach(player.x, player.z);
        player.x = clamped.x;
        player.z = clamped.z;
        if (keys.current.x || keys.current.z) player.yaw = Math.atan2(keys.current.x, keys.current.z);
      }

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
      } else {
        walker.walking = false;
      }
      wayfinder.position.set(walker.x, 0, walker.z);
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
        member.group.position.set(member.x, member.walking ? Math.abs(Math.sin(time * 8)) * 0.05 : 0, member.z);
      });

      if (shot) {
        const preset = SHORE_CAMERAS[shot];
        camera.position.set(preset.position[0], preset.position[1], preset.position[2]);
        camera.lookAt(preset.target[0], preset.target[1], preset.target[2]);
      } else {
        const height = 22 - ease * 16.2;
        const back = 20 - ease * 12.2;
        camera.position.set(player.x, height, player.z + back);
        camera.lookAt(player.x, 1.1, player.z - 2);
      }
      renderer.render(scene, camera);
      if (!shot) paintLabels();
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      draco.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === root) root.removeChild(renderer.domElement);
    };
  }, [shot]);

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
      {shot && <p className="shore-shot-caption">Claude's fire · lit path · Shared Table · Quiet Path · AI Legend Wayfinder</p>}
      {!shot && (
        <div className="shore-hud">
          <p className="eyebrow">Koh Phangan shore</p>
          <p>{LIT_PATH_SENTENCE}</p>
          <p className="fine">{ready ? "Walk with the pad or the arrow keys. The globe is still here when you leave." : "Flying down to the welcome circle."}</p>
          <button type="button" className="choice" onClick={onClose}>Back to the globe</button>
        </div>
      )}
      {!shot && (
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
