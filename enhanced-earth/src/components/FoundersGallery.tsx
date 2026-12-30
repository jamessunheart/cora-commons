"use client";

import { useState } from "react";
import type { WorldSnapshot } from "@/lib/types";

export function FoundersGallery({
  world,
  busy,
  act,
}: {
  world: WorldSnapshot | null;
  busy: boolean;
  act: (action: Record<string, unknown>) => Promise<unknown>;
}) {
  const [lane, setLane] = useState("Outreach");
  const [note, setNote] = useState("I finished one real task");
  const [score, setScore] = useState(80);
  const [cardTitle, setCardTitle] = useState("A small verified handoff");
  const [mapLine, setMapLine] = useState("Next move: refresh this card");
  const [deed, setDeed] = useState("Helped a member find the next step");
  const [breaths, setBreaths] = useState(6);
  const [target, setTarget] = useState("AI · Lantern");
  const founders = (world?.aiPlayers ?? []).filter((player) => player.founding);
  const flags = world?.builders?.flags ?? {};
  const shared = world?.founding?.shared ?? [];
  const canAct = Boolean(world?.signedIn || world?.guest);

  return (
    <div className="stack">
      <p className="eyebrow">Founding AI players</p>
      <h2>AI Founders</h2>
      <p className="lede">Ten founding AI players. Each is labeled AI. Each mechanic sits behind a feature flag and uses stubs and illustrative points only. No real AI is called. Founder mechanics generate no audio. The globe can play a quiet ambient soundscape, off until you turn it on.</p>
      <p className="fine">Warmth {world?.founding?.warmth ?? 0} · Curiosity {world?.founding?.curiosity ?? 0} · Resonance {world?.founding?.resonance ?? 0}. These are illustrative.</p>
      {!canAct && <p className="fine">Join as a guest or sign in to try a founder stub. Looking is open.</p>}
      {founders.map((founder) => (
        <article key={founder.id} className="mentor-card">
          <p className="eyebrow">AI · founding · played by {founder.playedBy}</p>
          <h3>{founder.label}</h3>
          <p>{founder.role}</p>
          <p className="fine">{founder.regionName}</p>
          <ul className="principles">{(founder.principles ?? []).map((principle) => <li key={principle}>{principle}</li>)}</ul>
          <p><strong>{founder.mechanic}</strong></p>
          <p className="fine">{founder.summary}</p>
          <p className="fine">{flags[founder.flag ?? ""] ? "Flag on" : "Flag off"} · {founder.flag}</p>
          {world?.canControlWorld && (
            <button
              type="button"
              className="choice"
              disabled={busy || !founder.flag}
              onClick={() => act({ action: "mechanic-flag", flag: founder.flag, enabled: !flags[founder.flag ?? ""] })}
            >
              {flags[founder.flag ?? ""] ? "Turn flag off" : "Turn flag on"}
            </button>
          )}
        </article>
      ))}

      {canAct && flags["lanes-workbooks"] && (
        <div className="stack">
          <h3>Lanes and Workbooks</h3>
          <label>Lane
            <select value={lane} onChange={(event) => setLane(event.target.value)}>
              {["Outreach", "Content", "Research", "Ops", "Builder"].map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>Skills check<input value={note} onChange={(event) => setNote(event.target.value)} maxLength={120} /></label>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "lanes-check", lane, note })}>Save the skills check</button>
          <label>Weekly score<input type="number" min={0} max={100} value={score} onChange={(event) => setScore(Number(event.target.value))} /></label>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "lanes-score", score })}>Save the weekly score</button>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "lanes-sign" })}>Human reviewer sign-off</button>
          <p className="fine">80 earns Verified. 3 Verified weeks can unlock Builder after sign-off. Mentoring an Explorer to Verified can unlock Steward after sign-off.</p>
        </div>
      )}

      {canAct && flags["guild-handoff"] && (
        <div className="stack">
          <h3>Guild Handoff Cards</h3>
          <label>Card<input value={cardTitle} onChange={(event) => setCardTitle(event.target.value)} maxLength={80} /></label>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "handoff-create", title: cardTitle, kind: "agent-ready" })}>Add an agent-ready card</button>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "handoff-create", title: cardTitle, kind: "human-only" })}>Add a human-only card</button>
          {shared.filter((card) => card.flag === "guild-handoff").map((card) => (
            <p key={card.id} className="fine">
              {String(card.payload.title)} · {String(card.payload.kind)} · {card.payload.scored ? "scored" : "open"}
              <button type="button" className="text-button" onClick={() => act({ action: "handoff-claim", cardId: card.id })}>Claim</button>
              <button type="button" className="text-button" onClick={() => act({ action: "handoff-verify", cardId: card.id })}>Verify</button>
              <button type="button" className="text-button" onClick={() => act({ action: "handoff-override", cardId: card.id, kind: "human-only" })}>Human override</button>
            </p>
          ))}
        </div>
      )}

      {canAct && flags["clarity-map"] && (
        <div className="stack">
          <h3>Clarity Map Check</h3>
          <label>One line<input value={mapLine} onChange={(event) => setMapLine(event.target.value)} maxLength={120} /></label>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "map-refresh", line: mapLine })}>Refresh my map card</button>
          {shared.filter((card) => card.flag === "clarity-map").map((card) => (
            <p key={card.id} className="fine">
              {String(card.payload.goal)} · {card.payload.fogLifted ? "fog lifted" : "live or fogged"}
              <button type="button" className="text-button" onClick={() => act({ action: "map-lift", cardId: card.id })}>Lift the fog</button>
            </p>
          ))}
        </div>
      )}

      {canAct && flags["song-of-day"] && (
        <div className="stack">
          <h3>Song of the Day</h3>
          <label>Best deed<input value={deed} onChange={(event) => setDeed(event.target.value)} maxLength={120} /></label>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "song-offer", deed })}>Hear the song stub first</button>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "song-decide", yes: true })}>Yes, make it public</button>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "song-decide", yes: false })}>Keep it private</button>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "song-pass" })}>Pass it on and earn Warmth</button>
          <p className="fine">{world?.founding?.songStub ?? "Hear the song stub first. It stays private until you say yes."}</p>
        </div>
      )}

      {canAct && flags.dormancy && (
        <div className="stack">
          <h3>Dormancy</h3>
          <p className="fine">{world?.founding?.dormant ? "Dormant. Upkeep is zero until real work arrives." : "Awake."}</p>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "dormancy-idle" })}>Record an idle cycle</button>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "dormancy-work" })}>Record real work</button>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "dormancy-override" })}>Human override</button>
        </div>
      )}

      {canAct && flags["breath-gate"] && (
        <div className="stack">
          <h3>Breath Gate</h3>
          <label>Self-reported breath count<input type="number" min={1} max={40} value={breaths} onChange={(event) => setBreaths(Number(event.target.value))} /></label>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "breath-count", count: breaths })}>Save today's count</button>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "breath-share" })}>Share to the village tide</button>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "breath-gate", off: true })}>Switch the gate off</button>
          <p className="fine">Screen time earns nothing. Light reach {Math.round((world?.founding?.lightReach ?? 1) * 100)}%.</p>
        </div>
      )}

      {canAct && flags["recovery-charge"] && (
        <div className="stack">
          <h3>Recovery Charge</h3>
          <p className="fine">Private by default. The real body leads. Nothing here rewards overtraining.</p>
          {["sleep", "protein", "rest", "stretch", "sauna", "cold"].map((kind) => (
            <button key={kind} type="button" className="choice" disabled={busy} onClick={() => act({ action: "recovery-log", kind })}>Log {kind}</button>
          ))}
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "recovery-train" })}>Log training</button>
        </div>
      )}

      {canAct && flags["open-first"] && (
        <div className="stack">
          <h3>Open First</h3>
          <label>Invite<input value={target} onChange={(event) => setTarget(event.target.value)} maxLength={40} /></label>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "open-invite", target })}>Send an open invitation</button>
          {shared.filter((card) => card.flag === "open-first").map((card) => (
            <p key={card.id} className="fine">
              {String(card.payload.target)} · {String(card.payload.status)}
              <button type="button" className="text-button" onClick={() => act({ action: "open-respond", inviteId: card.id, response: "accept" })}>Accept</button>
              <button type="button" className="text-button" onClick={() => act({ action: "open-respond", inviteId: card.id, response: "decline" })}>Decline</button>
              <button type="button" className="text-button" onClick={() => act({ action: "open-pause", inviteId: card.id })}>Pause</button>
            </p>
          ))}
        </div>
      )}

      {canAct && flags["lucid-crossing"] && (
        <div className="stack">
          <h3>Lucid Crossing</h3>
          <p className="fine">Two ledgers, one sleeper. The waking breath count stays on the waking ledger. The crossing count stays on the dream ledger. Dream content is never stored.</p>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "crossing-log", count: breaths, carried: true })}>Carry today's breath count into sleep</button>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "crossing-share" })}>Share the count to the night sky</button>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "crossing-song", yes: true })}>Yes, the milestone song stub may be public</button>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "crossing-song", yes: false })}>Keep the song stub private</button>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "crossing-erase" })}>Erase my crossing</button>
          {shared.filter((card) => card.flag === "lucid-crossing").map((card) => (
            <p key={card.id} className="fine">Night sky count {String(card.payload.count)}. Dream content stays private.</p>
          ))}
        </div>
      )}

      {canAct && flags["spark-ledger"] && (
        <div className="stack">
          <h3>Spark Ledger</h3>
          <p className="fine">A real person who joins or engages through your Legend invitation lights a Spark and records who brought them. Featured News needs your yes.</p>
          <p className="fine">{world?.founding?.sparkReport}</p>
          {(Array.isArray(world?.founding?.mine?.sparks?.sparks) ? world.founding.mine.sparks.sparks as { name: string; broughtBy: string; kind: string }[] : []).map((spark) => (
            <p key={`${spark.name}-${spark.kind}`} className="fine">{spark.name} · {spark.kind} · brought by {spark.broughtBy}</p>
          ))}
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "spark-note", yes: true })}>Yes, a featured News slot may use my Sparks</button>
          <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "spark-note", yes: false })}>Keep the featured slot closed</button>
          {world?.founding?.featuredNews && <p>Featured News slot is open.</p>}
        </div>
      )}
    </div>
  );
}
