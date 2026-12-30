/** Shared scene flag. Off until Claude's village.js and village.scene.json are posted and the flag is turned on. */
export const mechanic = {
  id: "shared-scene",
  flag: "shared-scene",
  title: "Shared scene",
  summary: "When this flag is on, the shore mounts Claude's village.js and village.scene.json. The globe, labels, quests, records, invite flow, and controls stay with the web window.",
  defaultEnabled: false,
} as const;

export function sharedSceneOn(flags: Record<string, boolean>): boolean {
  return flags[mechanic.flag] === true;
}
