import { cleanAvatarName } from "./game.ts";
import { FOUNDING_AI } from "./founders.ts";

export const FOUNDING_FIVE_LIMIT = 5;
export const FIRST_MISSION =
  "Tend one small light on Classic Earth, then come back. This is an invitation.";
export const BUILDER_INVITE_PATTERN = /^[a-z0-9]{8,16}$/;

export type FirstPathStep = "globe" | "welcome" | "charter" | "legend" | "adopt" | "mission" | "done";

export function foundingFiveOpen(awarded: number): boolean {
  return awarded < FOUNDING_FIVE_LIMIT;
}

export function canGenerateBuilderInvite(input: { signedIn: boolean; member: boolean }): boolean {
  return input.signedIn && input.member;
}

export function cleanBuilderInvite(value: string): string | null {
  const code = value.trim().toLowerCase();
  return BUILDER_INVITE_PATTERN.test(code) ? code : null;
}

export function avatarNameFromLegend(legendName: string): string {
  const named = legendName.trim().replace(/^the legend of\s+/i, "").trim();
  const clipped = named.slice(0, 24).trim();
  return cleanAvatarName(clipped) ?? "Builder";
}

export function founderById(id: string) {
  return FOUNDING_AI.find((founder) => founder.id === id) ?? null;
}

export function isFounderAdoptMode(value: string): value is "adopt" | "adopted" {
  return value === "adopt" || value === "adopted";
}

export function firstPathStep(input: {
  agreed: boolean;
  legendName: string | null;
  characterName: string | null;
  avatar: boolean;
  firstPathDone: boolean;
}): FirstPathStep {
  if (input.firstPathDone || input.avatar) return "done";
  if (!input.agreed) return "welcome";
  if (!input.legendName) return "legend";
  if (!input.characterName) return "adopt";
  return "mission";
}
