/** Loads Claude's shared village through openVillage and buildVillage. */

export const SHARED_SCENE_FLAG = "shared-scene";
export const VILLAGE_MODULE = "/one/village.scene.json";
export const VILLAGE_SCENE = "/one/village.scene.json";
export const VILLAGE_LOADER = "src/one/village.js";

export type SharedSceneHandle = { dispose: () => void };

export function sharedSceneOn(flags: Record<string, boolean>): boolean {
  return flags[SHARED_SCENE_FLAG] === true;
}

export async function mountSharedScene(
  host: HTMLElement,
  shot: "desktop" | "phone" | null,
): Promise<SharedSceneHandle | null> {
  const THREE = await import("three");
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const { openVillage } = await import("@/one/window.js");
  const opened = await openVillage({ THREE, GLTFLoader, host, base: "/one/" });
  if (opened.stats().missing.length) {
    opened.close();
    return null;
  }
  if (shot) opened.shot(shot === "phone" ? "arrival_phone" : "arrival");
  return { dispose: () => opened.close() };
}
