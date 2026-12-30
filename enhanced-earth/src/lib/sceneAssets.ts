/** Public stand-in names and the access-controlled route for private originals. */

export const PRIVATE_ASSET_ROUTE = "/api/one-world-assets";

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

export const PRIVATE_ASSET_FILES = [
  "gate.glb",
  "stall.glb",
  "boulders.glb",
  "palm.glb",
  "lodge.glb",
  "tree.glb",
  "boat.glb",
  "table.glb",
] as const;

export function isPrivateAssetFile(name: string): boolean {
  return (PRIVATE_ASSET_FILES as readonly string[]).includes(name);
}
