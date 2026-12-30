import { placeForIssue } from "./buildersLiveRules.ts";

export const QUEST_LABELS = ["one-world", "ai-build"] as const;
export const QUEST_REWARD_DEFAULT = 12;
export const QUEST_REWARD_MAX = 40;
export const QUEST_POLL_MS = 5 * 60_000;
export const COMMONS_QUEST_REPO = "jamessunheart/cora-commons";

export type QuestHost = {
  id: string;
  name: string;
  joinCode: string | null;
  regionLabel: string;
  lat: number;
  lng: number;
};

export function isQuestLabel(labels: string[]): boolean {
  return labels.some((label) => (QUEST_LABELS as readonly string[]).includes(label));
}

export function questReward(body: string): number {
  const match = /reward:\s*(\d{1,3})/i.exec(body);
  const value = match ? Number(match[1]) : QUEST_REWARD_DEFAULT;
  if (!Number.isFinite(value)) return QUEST_REWARD_DEFAULT;
  return Math.max(1, Math.min(QUEST_REWARD_MAX, Math.floor(value)));
}

export function questIssueUrl(number: number): string {
  return `https://github.com/${COMMONS_QUEST_REPO}/issues/${number}`;
}

export function isPublicIssueUrl(url: string, number: number): boolean {
  return url === questIssueUrl(number);
}

export function publicQuestPlace(place: string): string {
  return place.replace(/^Example host\s*·\s*/i, "").trim() || place;
}

export function placeForQuest(
  number: number,
  title: string,
  body: string,
  hosts: QuestHost[],
): { lat: number; lng: number; place: string; hostId: string | null } {
  const text = `${title} ${body}`.toLowerCase();
  const host = hosts.find((item) => {
    const region = item.regionLabel.split(",")[0]?.toLowerCase() ?? "";
    return (
      (item.joinCode && text.includes(item.joinCode.toLowerCase())) ||
      text.includes(item.name.toLowerCase()) ||
      (region.length > 2 && text.includes(region))
    );
  });
  if (host) return { lat: host.lat, lng: host.lng, place: host.name, hostId: host.id };
  const place = placeForIssue(number, title, body);
  return { ...place, hostId: null };
}

export function questCompleted(input: {
  issueClosed: boolean;
  merged: boolean;
  referencesIssue: boolean;
}): boolean {
  return input.issueClosed && input.merged && input.referencesIssue;
}

export function builderOwnerKey(builderId: string): string | null {
  if (builderId === "grok") return "ai:grok-wayfinder";
  if (builderId === "claude" || builderId === "chatgpt") return `ai:builder-${builderId}`;
  return null;
}
