export const mechanic = {
  id: "breath-gate",
  flag: "breath-gate",
  title: "Breath Gate",
  summary: "A self-reported breath count powers the day's light. Screen time earns nothing.",
  defaultEnabled: false,
} as const;

export function lightReach(count: number): number {
  const safe = Math.max(0, Math.min(40, Math.floor(count)));
  return safe / 40;
}

export function screenTimePoints(): number {
  return 0;
}

export function cleanBreathCount(value: number): number | null {
  if (!Number.isInteger(value) || value < 1 || value > 40) return null;
  return value;
}
