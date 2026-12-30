/** Loads Claude's shared shore scene when the shared-scene flag is on. The files are village.js and village.scene.json. */

export const SHARED_SCENE_FLAG = "shared-scene";
export const VILLAGE_MODULE = "/village.js";
export const VILLAGE_SCENE = "/village.scene.json";

export type SharedSceneHandle = { dispose: () => void };

type VillageModule = {
  mount?: (host: HTMLElement, scene: unknown, shot: "desktop" | "phone" | null) => SharedSceneHandle | void;
  default?: (host: HTMLElement, scene: unknown, shot: "desktop" | "phone" | null) => SharedSceneHandle | void;
};

export function sharedSceneOn(flags: Record<string, boolean>): boolean {
  return flags[SHARED_SCENE_FLAG] === true;
}

export async function mountSharedScene(
  host: HTMLElement,
  shot: "desktop" | "phone" | null,
): Promise<SharedSceneHandle | null> {
  const sceneRes = await fetch(VILLAGE_SCENE, { cache: "no-store" });
  if (!sceneRes.ok) return null;
  const scene = await sceneRes.json();
  const load = new Function("url", "return import(url)") as (url: string) => Promise<VillageModule>;
  const mod = await load(VILLAGE_MODULE);
  const mount = mod.mount ?? mod.default;
  if (typeof mount !== "function") return null;
  const handle = mount(host, scene, shot);
  return handle && typeof handle.dispose === "function" ? handle : { dispose() {} };
}
