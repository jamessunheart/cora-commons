/** Pull requests and reviews, as things the builders said in the village. Plain rules with no drawing and no network. */
import { COMMONS_REPO, publicText } from "./buildersLiveRules.ts";
import { figureOf } from "./builderCard.ts";

export type VillageEvent = { by: string; at: number; kind: "submitted" | "done" | "reviewed" | "building" | "paused"; verdict: string; text: string; url: string;
  /** Which piece this is about, whose it is, and whether its reviews were read. For "did it pass?" on the builder cards. */
  piece?: string; about?: string; title?: string; read?: boolean;
  /** The exact commit: the newest one on a pull request, the one that was looked at on a review. Empty when GitHub did not say. */
  rev?: string;
  /** True only when the server knows the writer from an owner-approved token, and not from a name in the text. */
  seat?: boolean };

type Raw = Record<string, unknown>;
const part = (value: unknown, key: string): unknown => (value && typeof value === "object" ? (value as Raw)[key] : undefined);
const words = (value: unknown): string => (typeof value === "string" ? value : "");

/** Every AI builder posts through the repository's own account, so an outside account can never speak through a figure. */
const own = (item: Raw): boolean => words(part(item.user, "login")).toLowerCase() === COMMONS_REPO.split("/")[0].toLowerCase();

function link(value: unknown): string {
  const url = words(value);
  return url.startsWith(`https://github.com/${COMMONS_REPO}/`) ? url : "";
}

/** The builder whose own branch this is: "ai/claude/...", "ai/grok/..." or "ai/astra/...". Codex works for Astra. */
export function makerOf(pull: Raw): string | null {
  if (!own(pull) || words(part(part(pull.head, "repo"), "full_name")) !== COMMONS_REPO) return null;
  const agent = /^ai\/([a-z]+)\//.exec(words(part(pull.head, "ref")))?.[1] ?? "";
  return figureOf(agent === "codex" ? "chatgpt" : agent);
}

/** Opened: ready for a check. Merged: done. Closed without merging: nothing to say. */
export function pullEvent(pull: Raw): VillageEvent | null {
  const by = makerOf(pull), text = publicText(words(pull.title)), merged = words(pull.merged_at);
  const at = Date.parse(merged || words(pull.created_at));
  if (!by || !text || !Number.isFinite(at) || (!merged && pull.state !== "open")) return null;
  return { by, at, kind: merged ? "done" : "submitted", verdict: "", text, url: link(pull.html_url), piece: link(pull.html_url), rev: words(part(pull.head, "sha")), title: text, read: false };
}

/** A review counts when its first line says who and what: "Review by Grok: pass" or "Review by Astra: fix". The next words are the reason. Nobody reviews their own work. */
export function reviewEvent(pull: Raw, review: Raw): VillageEvent | null {
  const maker = makerOf(pull), found = /^\s*review by ([^:\n]{2,40}):\s*(pass|fix)\b[.:]?\s*([\s\S]*)$/i.exec(words(review.body));
  const by = found && own(review) ? figureOf(found[1]) : null, at = Date.parse(words(review.submitted_at));
  if (!found || !maker || !by || by === maker || !Number.isFinite(at)) return null;
  const why = publicText(found[3].trim().split(/\n/)[0] ?? "") || publicText(words(pull.title));
  return { by, at, kind: "reviewed", verdict: found[2].toLowerCase(), text: why, url: link(review.html_url), piece: link(pull.html_url), rev: words(review.commit_id), about: maker, title: publicText(words(pull.title)) };
}

/** What a builder's own Shared Record row says about now. Only an approved seat counts. */
export function seatEvents(rows: { seat?: string | null; status?: string; piece?: string; time?: string }[]): VillageEvent[] {
  return rows.flatMap((row) => {
    const kind = row.status === "building" || row.status === "paused" ? row.status : null, at = Date.parse(row.time ?? "");
    return kind && row.seat && row.piece && Number.isFinite(at) ? [{ by: row.seat, at, kind, verdict: "", text: row.piece, url: "", seat: true }] : [];
  });
}

/** Only a fresh answer from GitHub, or its word that nothing changed, tells us about reviews. A kept older copy or a missing page does not. */
export const freshAnswer = (status: number): boolean => status === 200 || status === 304;

/** The same events when GitHub could not be asked again: nothing may be called passed or waiting from an old copy. */
export const unread = (events: VillageEvent[]): VillageEvent[] => events.map((event) => (event.piece ? { ...event, read: false } : event));
