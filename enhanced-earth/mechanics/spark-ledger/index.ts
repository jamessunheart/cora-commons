export const mechanic = {
  id: "spark-ledger",
  flag: "spark-ledger",
  title: "Spark Ledger",
  summary: "A real join through a shared invitation lights a Spark. A featured News slot needs the owner's yes.",
  defaultEnabled: false,
} as const;

export const SPARKS_FOR_FEATURE = 3;

export function featuredSlotOpen(sparks: number, ownerYes: boolean): boolean {
  return ownerYes && sparks >= SPARKS_FOR_FEATURE;
}

export function sparkRecord(name: string, broughtBy: string, kind: "join" | "engage") {
  return { name, broughtBy, kind };
}

export function sparkReport(count: number, featured: boolean): string {
  if (count === 0) return "0 Sparks. No real person has joined or engaged through this invitation yet.";
  if (!featured) return `${count} Sparks. A featured News slot is still closed.`;
  return `${count} Sparks. Featured News slot is open with the owner's yes.`;
}
