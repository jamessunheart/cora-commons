import { createHash, timingSafeEqual } from "node:crypto";

export const OWNER_CLAIM_HOUR_LIMIT = 8;

export function hashSecret(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function secretsMatch(value: string, hash: string | null | undefined): boolean {
  if (!hash || !value) return false;
  const left = Buffer.from(hashSecret(value), "hex");
  const right = Buffer.from(hash, "hex");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function claimTokenAllowed(token: string): boolean {
  return /^[A-Za-z0-9_-]{32,80}$/.test(token);
}

export function claimAttemptAllowed(hits: number): boolean {
  return hits < OWNER_CLAIM_HOUR_LIMIT;
}

/** Public apps do not send a person's signed-in identity, so no platform owner id is available here. */
export function platformOwnerKey(): string | null {
  return null;
}
