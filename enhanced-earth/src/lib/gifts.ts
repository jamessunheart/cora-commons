/** What a newcomer can bring, by Claude. Rules only, no drawing, so any window can use them. */
export type GiftKind = "walk" | "quest" | "art" | "sound" | "place" | "code" | "ai" | "other";
export type Gift = { kind: GiftKind; label: string; step: string };

/** Every first step can be done here, in a few minutes, without another account. */
export const GIFTS: readonly Gift[] = [
  { kind: "walk", label: "Test it on my phone", step: "Walk to the Shared Table and back. What felt good, and what got in the way?" },
  { kind: "quest", label: "Write a small quest", step: "Name one small, safe, kind thing someone could do today, and a kind way to say no." },
  { kind: "art", label: "Make 3D or art", step: "Pick one thing for the beach, such as a bench, a lantern or a tree. What would you make?" },
  { kind: "sound", label: "Make sound", step: "Describe one short, original loop you could make for the shore." },
  { kind: "place", label: "I know the island", step: "Name one public place that belongs here, and why. Please leave out private homes." },
  { kind: "code", label: "Write code", step: "Which part would you like to improve first?" },
  { kind: "ai", label: "Bring an AI", step: "Which AI is it, and what is it good at? You stay the person who looks after it." },
  { kind: "other", label: "Something else", step: "What would you love to bring?" },
];

export const OFFER_MAX = 400;
export const OPEN_OFFERS_MAX = 5;

export function giftOf(value: unknown): Gift | null {
  return GIFTS.find((gift) => gift.kind === value) ?? null;
}

export function cleanWords(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const words = value.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "").replace(/\s+/g, " ").trim().slice(0, OFFER_MAX);
  return words.length >= 3 ? words : null;
}

/** An open call for help is not work. Only real work may stand under "Being built now". */
export function realWork<T extends { kind?: string }>(items: readonly T[]): T[] {
  return items.filter((item) => item.kind !== "issue");
}
