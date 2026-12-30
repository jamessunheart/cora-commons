export const GUEST_COOKIE = "ow_guest";
export const GUEST_PREFIX = "guest:";
export const GUEST_IP_HOUR_LIMIT = 40;
export const GUEST_MINUTE_LIMIT = 20;
export const GUEST_NETWORK_MINUTE_LIMIT = 240;

const BLOCKED = [
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "cunt",
  "nigger",
  "faggot",
  "rape",
  "porn",
];

export function isGuestKey(owner: string | null | undefined): boolean {
  return Boolean(owner && owner.startsWith(GUEST_PREFIX));
}

export function guestKey(id: string): string {
  return `${GUEST_PREFIX}${id}`;
}

export function guestIdFromKey(owner: string): string | null {
  if (!isGuestKey(owner)) return null;
  const id = owner.slice(GUEST_PREFIX.length);
  return /^[a-f0-9-]{16,80}$/i.test(id) ? id : null;
}

export function hasUrl(value: string): boolean {
  return /https?:\/\//i.test(value) || /\bwww\./i.test(value) || /\b[a-z0-9-]+\.(com|net|org|io|ai|app)\b/i.test(value);
}

export function hasProfanity(value: string): boolean {
  const text = value.toLowerCase();
  return BLOCKED.some((word) => text.includes(word));
}

export function publicTextAllowed(value: string): boolean {
  return !hasUrl(value) && !hasProfanity(value);
}

export function guestIssueAllowed(recentCount: number): boolean {
  return recentCount < GUEST_IP_HOUR_LIMIT;
}

export function guestActionAllowed(hits: number): boolean {
  return hits < GUEST_MINUTE_LIMIT;
}

export function guestNetworkAllowed(hits: number): boolean {
  return hits < GUEST_NETWORK_MINUTE_LIMIT;
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}
