/** Sit down, by Claude. Off until its feature flag is on. The rules are in src/one/sit.js. */
export const mechanic = {
  id: "sit-down",
  flag: "sit-down",
  title: "Sit down",
  summary: "When this flag is on, you can sit on any bench in the shared village. Round the fire you face the fire, and on the quiet bench you face the sea. Walking stands you up.",
  defaultEnabled: false,
} as const;

export function sitDownOn(flags: Record<string, boolean>): boolean {
  return flags[mechanic.flag] === true;
}
