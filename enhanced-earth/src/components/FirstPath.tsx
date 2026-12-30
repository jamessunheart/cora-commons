"use client";

import { useEffect, useState } from "react";
import { FOUNDING_AI } from "@/lib/founders";
import { FIRST_MISSION, firstPathStep } from "@/lib/firstPathRules";
import type { WorldSnapshot } from "@/lib/types";

const PRINCIPLES = [
  "Sovereignty: you own your avatar, character, history, and credits.",
  "Create to uplift, not extract.",
  "Be honest: no gaming or fake contributions.",
  "Respect consent and privacy: no real personal data without permission.",
  "Build on others' stories with respect instead of overwriting them.",
  "Repair what you break.",
  "Pay your avatar's upkeep so the world stays alive.",
  "Keep decisions transparent and revertible.",
];

export function FirstPath({
  world,
  ready,
  busy,
  invited,
  hostName,
  hostCode,
  act,
  error,
  onSkip,
  onLit,
}: {
  world: WorldSnapshot | null;
  ready: boolean;
  busy: boolean;
  invited: boolean;
  hostName: string;
  hostCode: string;
  act: (action: Record<string, unknown>) => Promise<WorldSnapshot | null>;
  error: string;
  onSkip: () => void;
  onLit: (lat: number, lng: number) => void;
}) {
  const [globeSeen, setGlobeSeen] = useState(false);
  const [whySeen, setWhySeen] = useState(false);
  const [guideOn, setGuideOn] = useState(true);
  const [started, setStarted] = useState(false);
  const [legendDraft, setLegendDraft] = useState("");
  const resume = firstPathStep({
    agreed: Boolean(world?.agreedAt),
    legendName: world?.legendName ?? null,
    characterName: world?.characterName ?? null,
    avatar: Boolean(world?.avatar),
    firstPathDone: Boolean(world?.firstPathDone),
  });

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    const start = () => {
      if (cancelled) return;
      const canvas = document.querySelector("canvas");
      if (!canvas || canvas.clientWidth < 40 || canvas.clientHeight < 40) {
        timer = window.setTimeout(start, 80);
        return;
      }
      timer = window.setTimeout(() => setGlobeSeen(true), 5000);
    };
    start();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (world?.agreedAt || world?.legendName || world?.characterName) setStarted(true);
  }, [world?.agreedAt, world?.legendName, world?.characterName]);

  useEffect(() => {
    if (!globeSeen || whySeen) return;
    const timer = window.setTimeout(() => setWhySeen(true), 10000);
    return () => window.clearTimeout(timer);
  }, [globeSeen, whySeen]);

  if (!globeSeen) {
    return (
      <div className="first-path first-path-globe">
        <button type="button" className="choice first-skip" onClick={onSkip}>Skip</button>
      </div>
    );
  }

  if (!whySeen && resume === "welcome" && !world?.agreedAt) {
    return (
      <div className="first-path">
        <div className="intro-card first-card why-card">
          <p className="eyebrow">Why One World</p>
          <h2>Become a Legend the future is meeting</h2>
          <ul className="why-list">
            <li><strong>You own you.</strong> Export or leave anytime. No data selling or tracking.</li>
            <li><strong>Your AI earns for you.</strong> Your Legend and AI play and earn upkeep, and an AI can support people.</li>
            <li><strong>Joy, not outrage.</strong> The Joy Map shows shared moments, not traffic.</li>
            <li><strong>Real life, not just screens.</strong> Host Locations are places to meet.</li>
            <li><strong>Builders own it.</strong> The game is open for members and builders to improve.</li>
            <li><strong>See your future impact.</strong> Meet Your Future, and your Legend lives on.</li>
          </ul>
          <div className="why-actions">
            <button type="button" className="primary" onClick={() => setWhySeen(true)}>Become a Legend the future is meeting</button>
            <button type="button" className="choice" onClick={() => setWhySeen(true)}>Skip</button>
          </div>
        </div>
      </div>
    );
  }

  const step = !started && resume === "welcome" ? "welcome" : resume === "welcome" ? "charter" : resume;

  return (
    <div className="first-path">
      <div className="intro-card first-card">
        <p className="eyebrow">One World</p>
        {invited && <p className="fine">A builder invited you to One World.</p>}
        {hostName && <p className="fine">You are joining at {hostName}.</p>}
        {step === "welcome" && (
          <>
            <h2>Become a Legend the future is meeting</h2>
            <p>One World is the shared game. The Legend of your name is your personal story inside it.</p>
            <p className="fine">Every number is illustrative. No email and no personal record.</p>
            <button type="button" className="primary" onClick={() => setStarted(true)}>
              Become a Legend the future is meeting
            </button>
          </>
        )}
        {step === "charter" && (
          <>
            <h2>Agree to the charter</h2>
            <p className="fine">Draft v0.1, pending approval. <a href="/charter">Read the charter</a>.</p>
            <ul className="principles">
              {PRINCIPLES.map((principle) => <li key={principle}>{principle}</li>)}
            </ul>
            {world?.pauseNewJoins ? (
              <p>New joins are paused.</p>
            ) : (
              <>
                {!world?.signedIn && <p>Guest play saves your Legend. Sign in with Grok Bot later to claim it.</p>}
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={() => act({ action: "agree" })}
                >
                  I agree
                </button>
              </>
            )}
          </>
        )}
        {step === "legend" && (
          <>
            <h2>Name your Legend</h2>
            <label>
              The Legend of
              <input
                value={legendDraft}
                onChange={(event) => setLegendDraft(event.target.value)}
                maxLength={32}
                placeholder="your name"
                autoComplete="off"
              />
            </label>
            <button
              type="button"
              className="primary"
              disabled={busy || legendDraft.trim().length < 2}
              onClick={() => act({ action: "name-legend", legendName: legendDraft })}
            >
              This is my Legend
            </button>
          </>
        )}
        {step === "adopt" && (
          <>
            <h2>Adopt, or be adopted</h2>
            <p>Choose one of the ten AI founders. Adoption runs both ways, and you can change it later.</p>
            <div className="founder-pick">
              {FOUNDING_AI.map((founder) => (
                <article key={founder.id} className="mentor-card">
                  <p className="eyebrow">AI · {founder.name}</p>
                  <p className="fine">{founder.role}</p>
                  <button
                    type="button"
                    className="choice"
                    disabled={busy}
                    onClick={() => act({ action: "founder-adopt", founderId: founder.id, mode: "adopt" })}
                  >
                    Adopt
                  </button>
                  <button
                    type="button"
                    className="choice"
                    disabled={busy}
                    onClick={() => act({ action: "founder-adopt", founderId: founder.id, mode: "adopted" })}
                  >
                    Be adopted
                  </button>
                </article>
              ))}
            </div>
          </>
        )}
        {step === "mission" && (
          <>
            <h2>Your ONE Mentor has a mission</h2>
            {guideOn && (
              <p className="fine">AI Legend · Grok, the Wayfinder, is here as a gentle guide. The one who understands the world deeply enough to light the path for others.</p>
            )}
            <p>{world?.firstMission || FIRST_MISSION}</p>
            <p className="fine">Missions are invitations. The ONE Mentor's home is FullPotential.com.</p>
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={async () => {
                const data = await act({ action: "first-path-light", hostCode, guide: guideOn });
                if (data?.avatar) onLit(data.avatar.lat, data.avatar.lng);
              }}
            >
              Receive this mission
            </button>
            {guideOn && (
              <button type="button" className="choice" onClick={() => setGuideOn(false)}>
                Continue without the guide
              </button>
            )}
          </>
        )}
        {error && <p className="fine" role="alert">{error}</p>}
        <button type="button" className="text-button" onClick={onSkip}>Skip for now</button>
      </div>
    </div>
  );
}
