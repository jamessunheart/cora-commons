/** Living people, by Claude. Off until its feature flag is on. The movement rules are in src/one/gait.js and the figure is in src/one/people.js. */
export const mechanic = {
  id: "living-people",
  flag: "living-people",
  title: "Living people",
  summary: "When this flag is on, people in the shared village have faces and hands, bend their knees when they walk, and look at you when you come near. A builder waves only when they left a current note.",
  defaultEnabled: false,
} as const;

export function livingPeopleOn(flags: Record<string, boolean>): boolean {
  return flags[mechanic.flag] === true;
}
