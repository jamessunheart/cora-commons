import { aiSurplusSupport } from "./simulation.ts";

export const HOST_KINDS = ["cafe", "coworking", "retreat", "beach"] as const;
export type HostKind = (typeof HOST_KINDS)[number];

export const EXAMPLE_HOST_MARK = "Example host (placeholder, not a real partner)";
export const HOST_UPKEEP_PER_MEMBER = 2;
export const SHARED_BUILD_MIN = 2;
export const SHARED_BUILD_BONUS = 4;

export function isHostKind(value: string): value is HostKind {
  return (HOST_KINDS as readonly string[]).includes(value);
}

export function cleanHostName(value: string): string | null {
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 3 || name.length > 48) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} .,'’-]*$/u.test(name)) return null;
  if (/\d{2,}/.test(name)) return null;
  return name;
}

export function cleanJoinCode(value: string): string | null {
  const code = value.trim().toLowerCase();
  return /^[a-z0-9]{6,16}$/.test(code) ? code : null;
}

export function sharedBuildUnlocked(joinCount: number): boolean {
  return joinCount >= SHARED_BUILD_MIN;
}

export function hostActivityPoints(memberUpkeep: number, bonusPoints: number): number {
  return Math.max(0, memberUpkeep) + Math.max(0, bonusPoints);
}

export function hostUpkeep(joinCount: number): number {
  return Math.max(0, joinCount) * HOST_UPKEEP_PER_MEMBER;
}

export function hostSurplus(pointsEarned: number, upkeepPaid: number): number {
  return aiSurplusSupport(pointsEarned, upkeepPaid);
}

export function hostKindLabel(kind: string): string {
  if (kind === "coworking") return "co-working space";
  if (kind === "cafe" || kind === "retreat" || kind === "beach") return kind;
  return "place";
}
