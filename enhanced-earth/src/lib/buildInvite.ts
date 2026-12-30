export const BUILD_INVITE_PATTERN = /^b[a-z0-9]{8,15}$/;

export const INVITE_TITLE = "One World - You've been invited to build";

export const INVITE_FLOW = ["title", "globe", "shore", "path", "fire"] as const;
export type InviteStage = (typeof INVITE_FLOW)[number] | "join" | "quest" | "explore";

export const INVITE_STAGE_MS: Record<(typeof INVITE_FLOW)[number], number> = {
  title: 10000,
  globe: 4200,
  shore: 3600,
  path: 2800,
  fire: 0,
};

export const BUILD_CREDITS = [
  "Grok",
  "Claude",
  "Astra/ChatGPT Unreal build",
  "Human builders",
] as const;

export type BuildInvitePublic = {
  code: string | null;
  inviterName: string | null;
};

export type BuildInviteReceipt = {
  kind: "build-invite-join";
  code: string;
  inviterName: string;
  joinedAt: string;
};

export function cleanBuildInvite(value: string | null | undefined): string | null {
  const code = (value ?? "").trim().toLowerCase();
  return BUILD_INVITE_PATTERN.test(code) ? code : null;
}

export function inviteEntry(pathname: string, search: string): { active: boolean; code: string | null } {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const code = cleanBuildInvite(params.get("invite"));
  const joinRoute = pathname === "/join" || pathname === "/join/";
  return { active: joinRoute || Boolean(params.get("invite")), code };
}

export function inviteLink(origin: string, code: string): string {
  return `${origin.replace(/\/$/, "")}/join?invite=${encodeURIComponent(code)}`;
}

export function nextInviteStage(stage: InviteStage): InviteStage {
  const index = INVITE_FLOW.indexOf(stage as (typeof INVITE_FLOW)[number]);
  if (index < 0 || index === INVITE_FLOW.length - 1) return "fire";
  return INVITE_FLOW[index + 1];
}

export function skipInviteStage(): InviteStage {
  return "fire";
}

export function inviteFlowMs(): number {
  return INVITE_FLOW.reduce((sum, stage) => sum + INVITE_STAGE_MS[stage], 0);
}

export function publicInviteView(code: string | null, inviterName: string | null): BuildInvitePublic {
  const name = (inviterName ?? "")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return { code, inviterName: name || null };
}

export function buildInviteReceipt(code: string, inviterName: string, joinedAt: string): BuildInviteReceipt {
  return {
    kind: "build-invite-join",
    code,
    inviterName: publicInviteView(code, inviterName).inviterName ?? "A builder",
    joinedAt,
  };
}

export function legendNameFromDraft(draft: string): string {
  const named = draft.trim().replace(/^the legend of\s+/i, "").trim().slice(0, 24);
  return named ? `The Legend of ${named}` : "";
}

export function whenLabel(iso: string, now = Date.now()): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return "";
  const start = new Date(now);
  const day = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const thenDay = new Date(then);
  const thenStart = Date.UTC(thenDay.getUTCFullYear(), thenDay.getUTCMonth(), thenDay.getUTCDate());
  const days = Math.round((day - thenStart) / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return thenDay.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function builderNowLine(name: string, summary: string | null, at: string | null, now = Date.now()): string {
  const work = (summary ?? "").replace(/\s+/g, " ").trim();
  if (!work) return `${name} · waiting`;
  const short = work.length > 64 ? `${work.slice(0, 61).trim()}…` : work;
  const when = at ? whenLabel(at, now) : "";
  return when ? `${name}, ${short}, ${when}` : `${name}, ${short}`;
}

export function latestBuilderWork(
  builderId: string,
  items: { builderId: string; summary: string; at: string }[],
): { summary: string; at: string } | null {
  const mine = items.filter((item) => item.builderId === builderId && item.summary.trim());
  mine.sort((a, b) => b.at.localeCompare(a.at));
  return mine[0] ? { summary: mine[0].summary, at: mine[0].at } : null;
}

/** Public shared-build notes. Names the work only. No private links. */
export const PUBLIC_BUILDER_WORK: { builderId: string; summary: string; at: string }[] = [
  { builderId: "claude", summary: "Tide Line patch", at: "2026-12-30T04:28:00.000Z" },
  { builderId: "claude", summary: "World Tree patch", at: "2026-12-30T05:20:00.000Z" },
  { builderId: "chatgpt", summary: "Koh Phangan map data", at: "2026-12-30T05:13:00.000Z" },
];

export function isPublicInviteHref(href: string): boolean {
  if (href.startsWith("/") && !href.startsWith("//")) return true;
  try {
    const url = new URL(href);
    return url.protocol === "https:" && url.hostname === "github.com" && url.pathname.startsWith("/jamessunheart/cora-commons");
  } catch {
    return false;
  }
}
