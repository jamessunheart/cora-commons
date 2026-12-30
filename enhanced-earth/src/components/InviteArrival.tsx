"use client";

import { useEffect, useState } from "react";
import {
  BUILD_CREDITS,
  INVITE_STAGE_MS,
  INVITE_TITLE,
  legendNameFromDraft,
  nextInviteStage,
  skipInviteStage,
  type InviteStage,
} from "@/lib/buildInvite";
import { GiftStep, OfferList, type OfferLine } from "@/components/GiftStep";

type QuestLink = { id: string; title: string; url: string; place: string };
type BuilderLine = { id: string; name: string; line: string };

export function InviteArrival({
  inviterName,
  builders,
  quests,
  busy,
  onStage,
  onAgreeAndName,
  onJoinReceipt,
  onExplore,
}: {
  inviterName: string | null;
  builders: BuilderLine[];
  quests: QuestLink[];
  busy: boolean;
  onStage: (stage: InviteStage) => void;
  onAgreeAndName: (legendName: string) => Promise<boolean>;
  onJoinReceipt: () => Promise<void>;
  onExplore: () => void;
}) {
  const [stage, setStage] = useState<InviteStage>("title");
  const [draft, setDraft] = useState("");
  const [legend, setLegend] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [saveNote, setSaveNote] = useState("");
  const [offers, setOffers] = useState<OfferLine[]>([]);
  const preview = legendNameFromDraft(draft);

  useEffect(() => {
    onStage(stage);
  }, [stage, onStage]);

  useEffect(() => {
    if (stage === "fire" || stage === "join" || stage === "quest" || stage === "explore") return;
    const wait = INVITE_STAGE_MS[stage];
    const timer = window.setTimeout(() => setStage(nextInviteStage(stage)), wait);
    return () => window.clearTimeout(timer);
  }, [stage]);

  useEffect(() => {
    void fetch("/api/invite?offers=mine")
      .then((response) => response.json())
      .then((data: { offers?: OfferLine[] }) => {
        if (Array.isArray(data.offers)) setOffers(data.offers);
      })
      .catch(() => undefined);
  }, []);

  const skip = () => setStage(skipInviteStage());
  const explore = () => {
    setStage("explore");
    onExplore();
  };

  if (stage === "explore") return null;

  return (
    <div className="invite-arrival" data-invite-stage={stage}>
      {stage === "title" && (
        <section className="invite-card-stage" aria-label="Invite arrival">
          <p className="eyebrow">Koh Phangan build</p>
          <h1>{INVITE_TITLE}</h1>
          {inviterName && <p className="lede">Invited by {inviterName}</p>}
          <p className="fine">The globe turns to the shore, the lit path, and the builders' fire.</p>
          <button type="button" className="choice" onClick={skip}>Skip</button>
        </section>
      )}
      {(stage === "globe" || stage === "shore" || stage === "path") && (
        <section className="invite-caption" aria-live="polite">
          <p className="eyebrow">{stage === "globe" ? "Koh Phangan" : stage === "shore" ? "The shore" : "The lit path"}</p>
          <p>{stage === "globe" ? "The globe turns to the build." : stage === "shore" ? "The camera glides down to the shore." : "The lit path leads to the builders' fire."}</p>
          <button type="button" className="choice" onClick={skip}>Skip</button>
        </section>
      )}
      {(stage === "fire" || stage === "join" || stage === "quest") && (
        <section className="build-site" aria-label="Build Site">
          <div className="build-site-scroll">
            <p className="eyebrow">Build Site</p>
            <h2>{stage === "join" ? "Join the build" : stage === "quest" ? "What you bring" : "The builders' fire"}</h2>
            {inviterName && <p className="fine">Invited by {inviterName}</p>}
            {stage !== "join" && stage !== "quest" && <p className="fine">Credits: {BUILD_CREDITS.join(", ")}.</p>}
            {stage === "fire" && (
              <>
                <h3>Recent work</h3>
                <ul>
                  {builders.length === 0 && <li>Builders Live is quiet just now.</li>}
                  {builders.slice(0, 4).map((builder) => (
                    <li key={builder.id}>{builder.line}</li>
                  ))}
                </ul>
                <h3>Open quests</h3>
                <ul>
                  {quests.length === 0 && <li>No public quest is open just now.</li>}
                  {quests.slice(0, 3).map((quest) => (
                    <li key={quest.id}>
                      <a href={quest.url} target="_blank" rel="noreferrer">{quest.title}</a>
                    </li>
                  ))}
                </ul>
                <OfferList offers={offers} />
              </>
            )}
            {stage === "quest" && (
              <GiftStep legend={legend} offers={offers} onOffers={setOffers} onExplore={explore} />
            )}
          </div>
          {stage === "join" && (
            <form
              className="stack invite-join"
              onSubmit={async (event) => {
                event.preventDefault();
                if (!preview || !agreed) return;
                setSaveNote("");
                const ok = await onAgreeAndName(preview);
                if (!ok) {
                  setSaveNote("Your name did not save. Please try again.");
                  return;
                }
                await onJoinReceipt();
                setLegend(preview);
                setStage("quest");
              }}
            >
              <label>
                Your name
                <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={24} placeholder="River" required />
              </label>
              <p className="fine">{preview || "The Legend of ___"}</p>
              <label className="agree">
                <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} required />
                <span>I agree to the <a href="/charter">One World charter</a>.</span>
              </label>
              {saveNote && <p role="alert">{saveNote}</p>}
              <button type="submit" className="primary" disabled={busy || !preview || !agreed}>Create your Legend</button>
            </form>
          )}
          {stage === "fire" && (
            <div className="invite-actions">
              <button type="button" className="primary" onClick={() => setStage("join")}>Join the build</button>
              <button type="button" className="choice" onClick={explore}>Just explore</button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
