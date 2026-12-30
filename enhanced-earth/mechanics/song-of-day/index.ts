export const mechanic = {
  id: "song-of-day",
  flag: "song-of-day",
  title: "Song of the Day",
  summary: "A song stub for the day's best deed. Public only with the owner's yes. Passing it on earns Warmth.",
  defaultEnabled: false,
} as const;

export function songStub(deed: string): string {
  const line = deed.trim() || "a quiet kindness";
  return `Song stub: golden light for ${line}. No audio is generated.`;
}

export function warmthForPass(passed: boolean): number {
  return passed ? 1 : 0;
}
