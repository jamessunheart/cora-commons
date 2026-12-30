"use client";

import { useEffect, useState } from "react";
import {
  BUILD_CREDITS,
  INVITE_STAGE_MS,
  INVITE_TITLE,
  inviteFlowMs,
  legendNameFromDraft,
  nextInviteStage,
  skipInviteStage,
  type InviteStage,
} from "@/lib/buildInvite";
import { HERO_POSTER_URL, HERO_VIDEO_URL } from "@/lib/heroFilm";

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

  const skip = () => setStage(skipInviteStage());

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
            <h2>{stage === "join" ? "Join the build" : "The builders' fire"}</h2>
            {inviterName && <p className="fine">Invited by {inviterName}</p>}
            {stage !== "join" && <p className="fine">Credits: {BUILD_CREDITS.join(", ")}.</p>}
            {stage === "fire" && (
              <>
                <h3>Being built now</h3>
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
                      <span className="fine"> · {quest.place}</span>
                    </li>
                  ))}
                </ul>
                {HERO_VIDEO_URL && (
                  <figure className="build-site-hero">
                    <img src={HERO_POSTER_URL} alt="Hero film of the Koh Phangan shore" />
                    <figcaption className="fine">Hero film slot</figcaption>
                  </figure>
                )}
                <p className="fine">Arrival stays under {Math.round(inviteFlowMs() / 1000)} seconds.</p>
              </>
            )}
            {stage === "quest" && (
              <div className="stack">
                <p>{legend} is ready. Pick a first quest.</p>
                {quests.slice(0, 3).map((quest) => (
                  <a key={quest.id} className="choice" href={quest.url} target="_blank" rel="noreferrer">{quest.title}</a>
                ))}
                <button type="button" className="choice" onClick={() => { setStage("explore"); onExplore(); }}>Just explore</button>
              </div>
            )}
          </div>
          {stage === "join" && (
            <form
              className="stack invite-join"
              onSubmit={async (event) => {
                event.preventDefault();
                if (!preview) return;
                const ok = await onAgreeAndName(preview);
                if (!ok) return;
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
              <p className="fine">Joining agrees to the One World principles.</p>
              <button type="submit" className="primary" disabled={busy || !preview}>Create your Legend</button>
            </form>
          )}
          {stage === "fire" && (
            <div className="invite-actions">
              <button type="button" className="primary" onClick={() => setStage("join")}>Join the build</button>
              <button type="button" className="choice" onClick={() => { setStage("explore"); onExplore(); }}>Just explore</button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
