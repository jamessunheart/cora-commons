export const mechanic = {
  id: "guild-handoff",
  flag: "guild-handoff",
  title: "Guild Handoff Cards",
  summary: "Cards are agent-ready or human-only, and score only after a second player verifies.",
  defaultEnabled: false,
} as const;

export function cardScores(input: { claimedBy: string | null; verifiedBy: string | null }): boolean {
  return Boolean(input.claimedBy && input.verifiedBy && input.claimedBy !== input.verifiedBy);
}

export function humanMayOverride(playerKind: string): boolean {
  return playerKind !== "ai";
}
