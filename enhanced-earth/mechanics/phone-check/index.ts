/** The phone check, by Claude. Off until its feature flag is on. The rules are in src/one/phoneCheck.js. */
export const mechanic = {
  id: "phone-check",
  flag: "phone-check",
  title: "Phone check",
  summary: "When this flag is on, the shared village has a button that walks you round for about half a minute, times the picture on your own device and checks that you stand still after Stop walking, after you let go, and after you leave the page. Nothing is sent.",
  defaultEnabled: false,
} as const;

export function phoneCheckOn(flags: Record<string, boolean>): boolean {
  return flags[mechanic.flag] === true;
}
