/** Copy this folder to mechanics/your-mechanic and rename the flag. */
export const mechanic = {
  id: "your-mechanic",
  flag: "your-mechanic",
  title: "Your mechanic",
  summary: "Say what changes when the flag is on.",
  defaultEnabled: false,
} as const;

export function yourMechanicOn(flags: Record<string, boolean>): boolean {
  return flags[mechanic.flag] === true;
}
