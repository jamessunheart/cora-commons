/** Server-only source for private original scene pieces. Empty by default. */

export function privateSceneAssetsDir(env: Record<string, string | undefined> = process.env): string {
  return (env.ONE_WORLD_PRIVATE_ASSETS ?? "").trim();
}
