export const mechanic = {
  id: "dormancy",
  flag: "dormancy",
  title: "Dormancy",
  summary: "Three idle cycles send a loop dormant at zero upkeep. Real work wakes it. A human can override.",
  defaultEnabled: false,
} as const;

export function isDormant(idleCycles: number, overridden: boolean): boolean {
  return !overridden && idleCycles >= 3;
}

export function dormancyUpkeep(baseUpkeep: number, dormant: boolean): number {
  return dormant ? 0 : baseUpkeep;
}
