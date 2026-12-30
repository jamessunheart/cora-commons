"use client";

import { useState } from "react";
import { GIFTS, OFFER_MAX, type Gift } from "@/lib/gifts";

export type OfferLine = { id: string; gift: string; words: string; reply: string | null };

async function post(body: Record<string, unknown>): Promise<{ offers?: OfferLine[]; error?: string }> {
  try {
    const response = await fetch("/api/invite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return (await response.json()) as { offers?: OfferLine[]; error?: string };
  } catch {
    return { error: "That didn't go through. Your words are still here, so please try again." };
  }
}

/** A newcomer picks what they bring and gets one small first step. By Claude. */
export function GiftStep({ legend, offers, onOffers, onExplore }: { legend: string; offers: OfferLine[]; onOffers: (offers: OfferLine[]) => void; onExplore: () => void }) {
  const [gift, setGift] = useState<Gift | null>(null);
  const [words, setWords] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <div className="stack" role="status">
        <p><b>Thank you. Your offer is at the fire.</b></p>
        <p>Stewards read the offers and can answer. An answer appears here when you open this page again on this device.</p>
        <button type="button" className="primary" onClick={onExplore}>Walk the shore</button>
        <button type="button" className="choice" onClick={() => { setSent(false); setGift(null); }}>Bring something else</button>
      </div>
    );
  }
  return (
    <div className="stack">
      <p>{legend ? `${legend}, welcome. What do you bring?` : "What do you bring?"}</p>
      <div className="gift-row">
        {GIFTS.map((item) => (
          <button key={item.kind} type="button" className="choice" aria-pressed={gift?.kind === item.kind} onClick={() => { setGift(item); setNote(""); }}>{item.label}</button>
        ))}
      </div>
      {gift && (
        <form
          className="stack invite-join"
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            setBusy(true);
            const result = await post({ action: "offer", gift: gift.kind, words });
            setBusy(false);
            if (!result.offers) {
              setNote(result.error ?? "That didn't go through. Please try again.");
              return;
            }
            onOffers(result.offers);
            setWords("");
            setSent(true);
          }}
        >
          <label>
            {gift.step}
            <textarea value={words} onChange={(event) => setWords(event.target.value)} maxLength={OFFER_MAX} rows={3} required minLength={3} />
          </label>
          <p className="fine">Only you and the Stewards see this. Please leave out private details.</p>
          {note && <p role="alert">{note}</p>}
          <button type="submit" className="primary" disabled={busy || words.trim().length < 3}>{busy ? "Sending" : "Bring it to the fire"}</button>
        </form>
      )}
      <OfferList offers={offers} />
      <button type="button" className="choice" onClick={onExplore}>Just explore</button>
    </div>
  );
}

export function OfferList({ offers }: { offers: OfferLine[] }) {
  if (!offers.length) return null;
  return (
    <>
      <h3>What you offered</h3>
      <ul>
        {offers.map((offer) => <li key={offer.id}>{offer.gift}: {offer.words}<br /><span className="fine">{offer.reply ? `Answer: ${offer.reply}` : "Waiting for an answer"}</span></li>)}
      </ul>
    </>
  );
}

/** Where the app owner and Stewards read and answer offers. It stays hidden from everyone else. */
export function OffersDesk() {
  const [offers, setOffers] = useState<(OfferLine & { name?: string })[] | null>(null);
  const [note, setNote] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  if (!offers) {
    return (
      <>
        <button
          type="button"
          className="pill-button"
          onClick={async () => {
            const response = await fetch("/api/invite?offers=all").catch(() => null);
            const data = response ? ((await response.json().catch(() => ({}))) as { offers?: OfferLine[]; error?: string }) : {};
            if (data.offers) setOffers(data.offers);
            else setNote(data.error ?? "Could not open the offers.");
          }}
        >
          Offers at the fire
        </button>
        {note && <p className="fine">{note}</p>}
      </>
    );
  }
  return (
    <section className="offers-desk" aria-label="Offers at the fire">
      <h2>Offers at the fire</h2>
      {offers.length === 0 && <p>Nobody has offered anything yet.</p>}
      {offers.map((offer) => (
        <div key={offer.id} className="stack">
          <p><b>{offer.name}</b> · {offer.gift}<br />{offer.words}</p>
          {offer.reply ? <p className="fine">Answered: {offer.reply}</p> : (
            <form
              className="invite-join"
              onSubmit={async (event) => {
                event.preventDefault();
                const result = await post({ action: "reply", id: offer.id, words: drafts[offer.id] ?? "" });
                if (result.offers) setOffers(result.offers);
                else setNote(result.error ?? "Could not save that answer.");
              }}
            >
              <label>Your answer<textarea rows={2} maxLength={OFFER_MAX} value={drafts[offer.id] ?? ""} onChange={(event) => setDrafts({ ...drafts, [offer.id]: event.target.value })} required minLength={3} /></label>
              <button type="submit" className="choice">Answer</button>
            </form>
          )}
        </div>
      ))}
      {note && <p role="alert">{note}</p>}
      <button type="button" className="choice" onClick={() => setOffers(null)}>Close</button>
    </section>
  );
}
