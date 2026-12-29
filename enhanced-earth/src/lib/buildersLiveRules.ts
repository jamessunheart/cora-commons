import { REGIONS } from "./game.ts";

export const COMMONS_REPO = "jamessunheart/cora-commons";
export const BUILDERS_LIVE_POLL_MS = 5 * 60_000;
export const PUBLIC_GITHUB_MINUTE_LIMIT = 12;

export function publicGithubReadAllowed(hits: number): boolean {
  return hits < PUBLIC_GITHUB_MINUTE_LIMIT;
}

export type BuilderKind = "claude" | "chatgpt" | "grok" | "human";

export type BuilderHome = {
  id: string;
  name: string;
  kind: BuilderKind;
  lat: number;
  lng: number;
};

export const BUILDER_HOMES: BuilderHome[] = [
  { id: "claude", name: "Claude", kind: "claude", lat: 52.52, lng: 13.405 },
  { id: "chatgpt", name: "ChatGPT / Codex", kind: "chatgpt", lat: 35.6762, lng: 139.6503 },
  { id: "grok", name: "Grok", kind: "grok", lat: 9.7319, lng: 100.0136 },
  { id: "human", name: "Human builder", kind: "human", lat: 38.7223, lng: -9.1393 },
];

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

export function publicText(value: string): string {
  return value.replace(EMAIL, "").replace(/\s+/g, " ").trim();
}

export function publicMarkdown(value: string): string {
  return value.replace(EMAIL, "").trim();
}

export function builderKind(name: string): BuilderKind {
  const text = name.toLowerCase();
  if (text.includes("claude") || text.includes("anthropic")) return "claude";
  if (text.includes("chatgpt") || text.includes("codex") || text.includes("openai") || text.includes("gpt")) return "chatgpt";
  if (text.includes("grok") || text.includes("xai")) return "grok";
  return "human";
}

export function builderId(name: string): string {
  const kind = builderKind(name);
  if (kind !== "human") return kind;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32);
  return slug || "human";
}

export function builtBy(body: string, branch: string): string {
  const line = body.split("\n").map((item) => item.trim()).find((item) => /^built by:/i.test(item));
  if (line) return publicText(line.replace(/^built by:/i, "")) || "Human builder";
  const match = /^ai\/([^/]+)\//i.exec(branch);
  if (match?.[1]) return publicText(match[1]);
  return "Human builder";
}

export function issueNumberFrom(text: string): number | null {
  const match = /(?:#|issues\/)(\d{1,6})/.exec(text);
  return match ? Number(match[1]) : null;
}

export function placeForIssue(number: number | null, title: string, body: string): { lat: number; lng: number; place: string } {
  const text = `${title} ${body}`.toLowerCase();
  const named = REGIONS.find((region) => text.includes(region.name.split(",")[0].toLowerCase()) || text.includes(region.id));
  if (named) return { lat: named.lat, lng: named.lng, place: named.name };
  if (text.includes("joy") || text.includes("koh phangan")) {
    const region = REGIONS.find((item) => item.id === "koh-phangan") ?? REGIONS[0];
    return { lat: region.lat, lng: region.lng, place: region.name };
  }
  if (text.includes("host")) {
    const region = REGIONS.find((item) => item.id === "bali") ?? REGIONS[0];
    return { lat: region.lat, lng: region.lng, place: region.name };
  }
  const index = Math.abs(number ?? title.length) % REGIONS.length;
  const region = REGIONS[index] ?? REGIONS[0];
  return { lat: region.lat, lng: region.lng, place: region.name };
}

export function mentionedBuilders(text: string): string[] {
  const found = new Set<string>();
  const pattern = /@(claude|chatgpt|codex|grok|human)\b/gi;
  for (const match of text.matchAll(pattern)) {
    const kind = builderKind(match[1] ?? "");
    found.add(kind === "human" && (match[1] ?? "").toLowerCase() === "codex" ? "chatgpt" : kind);
  }
  return [...found];
}

export function memoryPath(agent: string): string {
  const id = builderId(agent);
  return `enhanced-earth/builders/${id}/MEMORY.md`;
}
