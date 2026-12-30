import { CLAUDE_FIRE, LIT_PATH_CENTER, SHARED_TABLE, grokPathParts, quietPathParts } from "./litPath.ts";

export const SHORE_SCALE = 48;
export const SHORE_ASSETS = [
  "palm",
  "bamboo-hut",
  "lantern",
  "longtail-boat",
  "fire-circle",
  "bench",
  "flower",
  "rock",
  "dock",
  "crystal",
  "shared-table",
  "path-stone",
  "welcome-arch",
  "fern",
  "wayfinder",
] as const;

export const SHORE_BUDGET = {
  maxAssetTriangles: 800,
  maxTextureSize: 256,
  mobileDrawCalls: 80,
  desktopDrawCalls: 140,
  mobileFirstLoadMs: 3000,
};

export const SHORE_CAMERAS = {
  desktop: { width: 1280, height: 800, fov: 46, position: [-18.8, 1.38, 5.8], target: [6.4, 0.62, -3.6] },
  phone: { width: 390, height: 844, fov: 82, position: [-18.0, 0.32, 0.05], target: [1.6, -3.2, -0.85] },
} as const;

export function toShore(lat: number, lng: number) {
  const east = (lng - LIT_PATH_CENTER.lng) * 111320 * Math.cos((LIT_PATH_CENTER.lat * Math.PI) / 180);
  const north = (lat - LIT_PATH_CENTER.lat) * 110540;
  return { x: east / SHORE_SCALE, z: -north / SHORE_SCALE };
}

export function shoreLandmarks() {
  return {
    welcome: { x: 0, z: 3.2 },
    fire: toShore(CLAUDE_FIRE.lat, CLAUDE_FIRE.lng),
    table: toShore(SHARED_TABLE.lat, SHARED_TABLE.lng),
    path: grokPathParts().map((part) => ({ ...part, ...toShore(part.lat, part.lng) })),
    quiet: quietPathParts().map((part) => ({ ...part, ...toShore(part.lat, part.lng) })),
  };
}

export function onBeach(x: number, z: number) {
  return x >= -22 && x <= 26 && z >= -8 && z <= 16;
}

export function clampToBeach(x: number, z: number) {
  return {
    x: Math.max(-20, Math.min(24, x)),
    z: Math.max(-6.5, Math.min(14, z)),
  };
}
