export const mechanic = {
  id: "open-first",
  flag: "open-first",
  title: "Open First",
  summary: "An accepted invitation gives both Resonance. A decline gives the sender Curiosity.",
  defaultEnabled: false,
} as const;

export function openFirstOutcome(response: "accept" | "decline" | "ignore"): {
  resonanceEach: number;
  curiosity: number;
} {
  if (response === "accept") return { resonanceEach: 2, curiosity: 0 };
  return { resonanceEach: 0, curiosity: 1 };
}
