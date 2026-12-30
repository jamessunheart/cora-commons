import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { publicText } from "./buildersLiveRules";
import { OPEN_OFFERS_MAX, cleanWords, giftOf } from "./gifts";

export type OfferView = { id: string; gift: string; words: string; reply: string | null; at: string; name?: string };
type Row = { id: string; gift: string; words: string; reply: string | null; created_at: string | Date; legend_name?: string | null };

const view = (row: Row): OfferView => ({
  id: row.id,
  gift: giftOf(row.gift)?.label ?? "Something else",
  words: row.words,
  reply: row.reply,
  at: new Date(row.created_at).toISOString(),
});

/** A person sees only their own offers. */
export async function myOffers(owner: string): Promise<OfferView[]> {
  const rows = await sql<Row>(
    `select id, gift, words, reply, created_at from build_offers where owner_key = $1 order by created_at desc limit 5`,
    [owner],
  );
  return rows.map(view);
}

export async function makeOffer(owner: string, gift: unknown, words: unknown): Promise<OfferView[]> {
  const kind = giftOf(gift);
  const clean = cleanWords(words);
  if (!kind || !clean) throw new Error("offer_words");
  const agreed = await sql<{ agreed_at: string | Date | null }>(`select agreed_at from player_state where owner_key = $1`, [owner]);
  if (!agreed[0]?.agreed_at) throw new Error("need_agreement");
  const open = await sql<{ n: string | number }>(
    `select count(*)::int as n from build_offers where owner_key = $1 and reply is null`,
    [owner],
  );
  if (Number(open[0]?.n ?? 0) >= OPEN_OFFERS_MAX) throw new Error("offer_full");
  await sql(`insert into build_offers (id, owner_key, gift, words) values ($1, $2, $3, $4)`, [`offer-${randomUUID()}`, owner, kind.kind, clean]);
  return myOffers(owner);
}

/** Every offer, for the app owner and Stewards only. */
export async function allOffers(owner: string, kind: string): Promise<OfferView[]> {
  const { assertCanControlWorld } = await import("./worldControls");
  await assertCanControlWorld(owner, kind);
  const rows = await sql<Row>(
    `select o.id, o.gift, o.words, o.reply, o.created_at, p.legend_name
     from build_offers o left join player_state p on p.owner_key = o.owner_key
     order by (o.reply is null) desc, o.created_at desc limit 60`,
  );
  return rows.map((row) => ({ ...view(row), name: publicText(row.legend_name ?? "") || "A newcomer" }));
}

export async function replyToOffer(owner: string, kind: string, id: unknown, reply: unknown): Promise<OfferView[]> {
  const { assertCanControlWorld } = await import("./worldControls");
  await assertCanControlWorld(owner, kind);
  const clean = cleanWords(reply);
  if (typeof id !== "string" || !clean) throw new Error("offer_words");
  await sql(`update build_offers set reply = $2, replied_at = now() where id = $1`, [id, clean]);
  return allOffers(owner, kind);
}
