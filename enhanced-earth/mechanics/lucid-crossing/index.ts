export const mechanic = {
  id: "lucid-crossing",
  flag: "lucid-crossing",
  title: "Lucid Crossing",
  summary: "Only a breath count goes on the shared night sky. Dream content stays private.",
  defaultEnabled: false,
} as const;

export function crossingMark(breathCount: number, carriedIntoSleep: boolean): boolean {
  return carriedIntoSleep && breathCount >= 1;
}

export function sharedNightSky(count: number): { count: number; dreamContent: null } {
  return { count, dreamContent: null };
}

export function songStubUnlocked(streak: number): boolean {
  return streak >= 3;
}

export function ledgersStaySeparate(wakingLedger: "waking", dreamLedger: "dream"): boolean {
  return wakingLedger === "waking" && dreamLedger === "dream";
}
