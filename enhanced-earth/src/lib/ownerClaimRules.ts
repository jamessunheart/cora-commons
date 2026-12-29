import { createHash, timingSafeEqual } from "node:crypto";

export const OWNER_CLAIM_HOUR_LIMIT = 8;
export const OWNER_CLAIM_TTL_MS = 48 * 60 * 60 * 1000;
export const OWNER_CLAIM_RETRIEVAL_HOUR_LIMIT = 8;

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

export function claimRetrievalAllowed(hits: number): boolean {
  return hits < OWNER_CLAIM_RETRIEVAL_HOUR_LIMIT;
}

export function claimStillOpen(input: {
  ownerKey: string | null;
  expiresAt: string | Date | null;
  now?: number;
}): boolean {
  if (input.ownerKey) return false;
  if (!input.expiresAt) return false;
  return new Date(input.expiresAt).getTime() > (input.now ?? Date.now());
}

export const PUBLIC_APP_ORIGIN = "https://enhanced-earth.apps.grok.bot";

export function claimOrigin(requestUrl: string, published: boolean): string {
  if (published) return PUBLIC_APP_ORIGIN;
  return new URL(requestUrl).origin;
}

export function claimLink(origin: string, token: string): string {
  return `${origin}/#claim=${token}`;
}

/** Public apps do not send a person's signed-in identity, so no platform owner id is available here. */
export function platformOwnerKey(): string | null {
  return null;
}
