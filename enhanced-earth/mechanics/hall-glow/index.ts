/** Self-contained mechanic. Off until its feature flag is on. */
export const mechanic = {
  id: "hall-glow",
  flag: "hall-glow",
  title: "Hall glow",
  summary: "When this flag is on, a gold glow marks the Hall of Builders on Enhanced Earth.",
  defaultEnabled: false,
} as const;

export function hallGlowOn(flags: Record<string, boolean>): boolean {
  return flags[mechanic.flag] === true;
}
