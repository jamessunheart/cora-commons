export const CONTROL_MINUTE_MS = 60_000;
export const CONTROL_DAILY_CAP = 8;
export const STATE_MINUTE_LIMIT = 60;
export const PUBLIC_WORLD_MINUTE_LIMIT = 30;

export function accountSub(ownerKey: string): string {
  return ownerKey.startsWith("preview:") ? ownerKey.slice("preview:".length) : ownerKey;
}

export function configuredOwnerSub(env: Record<string, string | undefined> = process.env): string {
  if ((env.CURSOR_APP_ID ?? "").trim() === "") return "user:dev";
  return "";
}

export function mayChangeWorldControls(input: {
  kind: string;
  sub: string;
  membershipLevel: string | null;
  ownerSub: string;
}): boolean {
  if (input.ownerSub !== "" && input.sub === input.ownerSub && (input.kind === "person" || input.kind === "guest")) {
    return true;
  }
  if (input.kind !== "person") return false;
  return input.membershipLevel === "steward";
}

export function controlRateDecision(input: {
  now: number;
  lastAt: number | null;
  changesToday: number;
  minuteMs?: number;
  dailyCap?: number;
}): { allowed: boolean; reason: "ok" | "minute" | "day" } {
  const minuteMs = input.minuteMs ?? CONTROL_MINUTE_MS;
  const dailyCap = input.dailyCap ?? CONTROL_DAILY_CAP;
  if (input.changesToday >= dailyCap) return { allowed: false, reason: "day" };
  if (input.lastAt !== null && input.now - input.lastAt < minuteMs) return { allowed: false, reason: "minute" };
  return { allowed: true, reason: "ok" };
}
