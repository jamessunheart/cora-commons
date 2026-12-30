import { aiSurplusSupport, splitSupport } from "./simulation.ts";

export const PARCEL_SHARE_POINTS = 10;
export const PARCEL_TOTAL_SHARES = 100;
export const PARCEL_TEND_EARN = 6;
export const PARCEL_TEND_UPKEEP = 2;
export const PARCEL_TEND_MS = 10 * 60 * 1000;
export const PARCEL_BUILD_POINTS = 8;
export const PARCEL_UNSUSTAINABLE_UPKEEP = 4;
export const PARCEL_SUSTAINABLE_MIN = 60;
export const PARCEL_SUSTAINABLE_EARN = 1;
export const PARCEL_UNSUSTAINABLE_DRAIN = 2;
export const PARCEL_DISCLAIMER = "Simulation only. No real ownership, securities or money.";
export const PARCEL_ASSET_MARK = "placeholder / not a real offer";

export const PARCEL_ASSET_KINDS = ["property", "farm", "forest", "building"] as const;
export type ParcelAssetKind = (typeof PARCEL_ASSET_KINDS)[number];

export type SustainabilityParts = {
  energy: number;
  water: number;
  materials: number;
  nature: number;
};

export function isParcelAssetKind(value: string): value is ParcelAssetKind {
  return (PARCEL_ASSET_KINDS as readonly string[]).includes(value);
}

export function shareCost(shares: number): number {
  return Math.max(0, Math.floor(shares)) * PARCEL_SHARE_POINTS;
}

export function canHoldShares(input: {
  shares: number;
  held: number;
  taken: number;
  points: number;
}): boolean {
  if (!Number.isInteger(input.shares) || input.shares < 1) return false;
  if (input.held + input.shares > PARCEL_TOTAL_SHARES) return false;
  if (input.taken + input.shares > PARCEL_TOTAL_SHARES) return false;
  return input.points >= shareCost(input.shares);
}

export function clampScore(value: number): number {
  return Math.min(100, Math.max(0, Math.floor(value)));
}

export function sustainabilityScore(parts: SustainabilityParts): number {
  const total = clampScore(parts.energy) + clampScore(parts.water) + clampScore(parts.materials) + clampScore(parts.nature);
  return Math.round(total / 4);
}

export function isSustainable(parts: SustainabilityParts): boolean {
  return sustainabilityScore(parts) >= PARCEL_SUSTAINABLE_MIN;
}

export function parcelSustainability(land: SustainabilityParts, builds: SustainabilityParts[]): number {
  if (builds.length === 0) return sustainabilityScore(land);
  const scores = [sustainabilityScore(land), ...builds.map((build) => sustainabilityScore(build))];
  return Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
}

export function nextEnhancement(score: number, sustainable: boolean): number {
  const current = Math.min(100, Math.max(0, Math.floor(score)));
  if (!sustainable) return current;
  return Math.min(100, current + 3);
}

export function stewardshipSurplus(): number {
  return aiSurplusSupport(PARCEL_TEND_EARN, PARCEL_TEND_UPKEEP);
}

export function splitSurplusByShares(total: number, shares: number[]): number[] {
  const weights = shares.map((share) => Math.max(0, Math.floor(share)));
  const sum = weights.reduce((count, share) => count + share, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const raw = weights.map((share) => Math.floor((total * share) / sum));
  let left = total - raw.reduce((count, share) => count + share, 0);
  const order = weights
    .map((share, index) => ({ share, index }))
    .sort((a, b) => b.share - a.share || a.index - b.index);
  for (const item of order) {
    if (left <= 0) break;
    if (item.share <= 0) continue;
    raw[item.index] += 1;
    left -= 1;
  }
  return raw;
}

export function equalSplit(total: number, count: number): number[] {
  return splitSupport(total, count);
}

export function parcelMeterDelta(builds: { sustainable: boolean }[]): { earn: number; upkeep: number } {
  let earn = 0;
  let upkeep = 0;
  for (const build of builds) {
    if (build.sustainable) earn += PARCEL_SUSTAINABLE_EARN;
    else upkeep += PARCEL_UNSUSTAINABLE_DRAIN;
  }
  return { earn, upkeep };
}

export function sustainableProposal(kind: string): { name: string } & SustainabilityParts {
  if (kind === "farm") return { name: "Regenerative beds", energy: 78, water: 82, materials: 74, nature: 86 };
  if (kind === "forest") return { name: "Restored canopy walk", energy: 80, water: 76, materials: 72, nature: 90 };
  if (kind === "building") return { name: "Daylight hall", energy: 84, water: 70, materials: 76, nature: 68 };
  return { name: "Rain garden court", energy: 74, water: 86, materials: 70, nature: 82 };
}

export function unsustainableBuild(): { name: string } & SustainabilityParts {
  return { name: "Unsustainable shed", energy: 28, water: 24, materials: 32, nature: 18 };
}
