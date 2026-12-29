export const mechanic = {
  id: "clarity-map",
  flag: "clarity-map",
  title: "Clarity Map Check",
  summary: "One live map card. After 7 days it fogs until the owner clears it.",
  defaultEnabled: false,
} as const;

export const FOG_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export function isFogged(updatedAt: number, now: number, lifted: boolean): boolean {
  if (lifted) return false;
  return now - updatedAt >= FOG_AFTER_MS;
}

export function cardInfluence(fogged: boolean): number {
  return fogged ? 0 : 1;
}
