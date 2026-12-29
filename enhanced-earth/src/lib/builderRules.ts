import { cleanShortText } from "./simulation.ts";

export const GUILD_ROLES = [
  { id: "designer", label: "Game designer" },
  { id: "world-builder", label: "World builder" },
  { id: "ai-builder", label: "AI builder" },
] as const;

export type GuildRole = (typeof GUILD_ROLES)[number]["id"];

export const BUILDER_MERGE_CREDITS = 12;

export type MechanicStatus =
  | "proposed"
  | "supported"
  | "testing"
  | "playtest"
  | "review"
  | "approved"
  | "merged"
  | "declined";

export function isGuildRole(value: string): value is GuildRole {
  return GUILD_ROLES.some((role) => role.id === value);
}

export function guildRoleLabel(value: string | null): string | null {
  return GUILD_ROLES.find((role) => role.id === value)?.label ?? null;
}

export function cleanMechanicTitle(value: string): string | null {
  return cleanShortText(value, 3, 60);
}

export function cleanMechanicSummary(value: string): string | null {
  return cleanShortText(value, 8, 180);
}

/** A cora-commons pull request or branch link, or a branch name. Does not fetch the link. */
export function cleanMechanicLink(value: string): string | null {
  const text = value.trim();
  if (text.length < 3 || text.length > 180) return null;
  if (/[<>\s]/.test(text)) return null;
  if (/^https:\/\/github\.com\/jamessunheart\/cora-commons\/(pull\/\d+|tree\/[A-Za-z0-9._\/-]+)$/.test(text)) {
    return text;
  }
  if (/^[A-Za-z0-9][A-Za-z0-9._\/-]{2,79}$/.test(text) && !text.includes("://")) return text;
  return null;
}

export function canSupportProposal(authorKey: string, supporterKey: string): boolean {
  return authorKey !== supporterKey;
}

export function nextMechanicStatus(status: string, action: string, supportCount: number): MechanicStatus | null {
  if (action === "support" && (status === "proposed" || status === "supported")) {
    return supportCount >= 1 ? "supported" : "proposed";
  }
  if (action === "test" && (status === "proposed" || status === "supported" || status === "testing")) return "testing";
  if (action === "playtest" && (status === "testing" || status === "playtest")) return "playtest";
  if (action === "submit" && status === "playtest") return "review";
  if (action === "approve" && status === "review") return "approved";
  if (action === "decline" && (status === "review" || status === "approved")) return "declined";
  if (action === "merge" && status === "approved") return "merged";
  return null;
}
