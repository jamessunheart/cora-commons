/** Self-contained mechanic. Off until its feature flag is on. */
export const mechanic = {
  id: "builder-ribbon",
  flag: "builder-ribbon",
  title: "Builder ribbon",
  summary: "When this flag is on, the globe header says the first players build the world.",
  defaultEnabled: false,
} as const;

export function builderRibbonOn(flags: Record<string, boolean>): boolean {
  return flags[mechanic.flag] === true;
}
