/** Private original scene pieces load from this URL only when it is set. Empty by default. */
export function privateSceneAssetsUrl(env: Record<string, string | undefined> = process.env): string {
  return (env.NEXT_PUBLIC_ONE_WORLD_PRIVATE_ASSETS ?? "").trim();
}

export const STAND_IN_ASSETS = [
  "world-tree",
  "lodge",
  "shared-table",
  "longtail-boat",
  "gate",
  "stall",
  "boulders",
  "palm",
] as const;
