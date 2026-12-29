export const mechanic = {
  id: "recovery-charge",
  flag: "recovery-charge",
  title: "Recovery Charge",
  summary: "Private recovery logs charge stamina. Training without recovery drains it.",
  defaultEnabled: false,
} as const;

export const RECOVERY_KINDS = ["sleep", "protein", "rest", "stretch", "sauna", "cold"] as const;

export function chargeStamina(stamina: number, recovered: boolean, trained: boolean): number {
  let next = stamina;
  if (recovered) next += 2;
  if (trained && !recovered) next -= 2;
  if (trained && recovered) next += 1;
  return Math.max(0, Math.min(20, next));
}

export function strengthUnlocked(training: number, recovery: number): boolean {
  if (training <= 0 || recovery <= 0) return false;
  const ratio = training / recovery;
  return ratio >= 0.5 && ratio <= 1.5;
}
