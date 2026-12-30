export const mechanic = {
  id: "lanes-workbooks",
  flag: "lanes-workbooks",
  title: "Lanes and Workbooks",
  summary: "Skills check, lane, daily quests, weekly scorecard. A human signs off each badge.",
  defaultEnabled: false,
} as const;

export const LANES = ["Outreach", "Content", "Research", "Ops", "Builder"] as const;

export function isLane(value: string): value is (typeof LANES)[number] {
  return (LANES as readonly string[]).includes(value);
}

export function weeklyVerified(score: number): boolean {
  return score >= 80 && score <= 100;
}

export function builderUnlocked(verifiedWeeks: number, signedOff: boolean): boolean {
  return signedOff && verifiedWeeks >= 3;
}

export function stewardUnlocked(explorerVerified: boolean, signedOff: boolean): boolean {
  return signedOff && explorerVerified;
}
