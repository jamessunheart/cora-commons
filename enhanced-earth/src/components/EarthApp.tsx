"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { GlobeCanvas, type GlobeLayer } from "@/components/GlobeCanvas";
import { CONTRIBUTIONS, EXAMPLE_AVATARS, REGIONS, contributionById, regionById } from "@/lib/game";
import { futureImpact, lapseView, LEVELS, PILLARS, simulatedFutures, stageForPoints, workYield } from "@/lib/simulation";
import { builderRibbonOn, hallGlowOn } from "@/lib/mechanics";
import { FoundersGallery } from "@/components/FoundersGallery";
import { FirstPath } from "@/components/FirstPath";
import { HostQr } from "@/components/HostQr";
import { HOST_KINDS } from "@/lib/hostRules";
import { readAgreement, saveAgreement } from "@/lib/agreement";
import { cleanBuilderInvite } from "@/lib/firstPathRules";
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

const STEPS = ["Join", "My Legend", "Character", "Adopt", "Avatar", "AI", "AI Founders", "Mentor", "Vision", "World", "Hosts", "Parcels", "Improve the Game", "Meet Your Future", "News", "Sovereignty"] as const;
type Step = (typeof STEPS)[number];

const EMPTY_FUND = { points: 0, credits: 0, operatorPoints: 0 };

export function EarthApp() {
  const [world, setWorld] = useState<WorldSnapshot | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [layer, setLayer] = useState<GlobeLayer>("enhanced");
  const [showParcels, setShowParcels] = useState(true);
  const [panelOpen, setPanelOpen] = useState(false);
  const [step, setStep] = useState<Step>("Join");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ lat: number; lng: number; nonce: number } | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState("Guide");
  const [regionId, setRegionId] = useState("koh-phangan");
  const [contribution, setContribution] = useState("helping");
  const [goal, setGoal] = useState("");
  const [visionTitle, setVisionTitle] = useState("");
  const [pillar, setPillar] = useState("flourishing");
  const [droneTask, setDroneTask] = useState("Help with a small task");
  const [openTree, setOpenTree] = useState(true);
  const [showObservers, setShowObservers] = useState(true);
  const [optimize, setOptimize] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lapse, setLapse] = useState(1);
  const [lapsing, setLapsing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [inviteCode, setInviteCode] = useState("");
  const [builderInvite, setBuilderInvite] = useState("");
  const [pathSkipped, setPathSkipped] = useState(false);
  const [copiedBuilder, setCopiedBuilder] = useState(false);
  const [hostCode, setHostCode] = useState("");
  const [hostNameDraft, setHostNameDraft] = useState("");
  const [hostKind, setHostKind] = useState("cafe");
  const [hostRegion, setHostRegion] = useState("koh-phangan");
  const [copiedHost, setCopiedHost] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [covenantPrinciples, setCovenantPrinciples] = useState(" \n \n ");
  const [mission, setMission] = useState("");
  const [voice, setVoice] = useState("");
  const [boundaries, setBoundaries] = useState("");
  const [stewards, setStewards] = useState("");
  const [covenantConsent, setCovenantConsent] = useState(false);
  const [situation, setSituation] = useState("");
  const [decisionSituation, setDecisionSituation] = useState("");
  const [decisionTaken, setDecisionTaken] = useState("");
  const [decisionReason, setDecisionReason] = useState("");
  const [decideScope, setDecideScope] = useState("this project");
  const [decideQuestion, setDecideQuestion] = useState("");
  const [spreadLegendId, setSpreadLegendId] = useState("legend-tesla");
  const [legendDraft, setLegendDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const [agentName, setAgentName] = useState("Visiting AI");
  const [issuedToken, setIssuedToken] = useState("");
  const [adoptScope, setAdoptScope] = useState("Guide the next small step");
  const [futureYears, setFutureYears] = useState(10);
  const [guildRole, setGuildRole] = useState("designer");
  const [mechanicTitle, setMechanicTitle] = useState("");
  const [mechanicSummary, setMechanicSummary] = useState("");
  const [mechanicFlag, setMechanicFlag] = useState("hall-glow");
  const [mechanicLink, setMechanicLink] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const snapshotAt = useRef(Date.now());
  const lapseFrame = useRef(0);

  async function refresh(action?: Record<string, unknown>) {
    const response = await fetch(action ? "/api/state" : "/api/world", {
      method: action ? "POST" : "GET",
      headers: action ? { "content-type": "application/json" } : undefined,
      body: action ? JSON.stringify(action) : undefined,
    });
    const data = (await response.json()) as WorldSnapshot & { error?: string };
    if (!response.ok) throw new Error(data.error || "Could not reach the shared world.");
    snapshotAt.current = Date.now();
    setWorld(data);
    if (data.issuedToken) setIssuedToken(data.issuedToken);
    setError("");
    return data;
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("invite");
    if (code) {
      setInviteCode(code);
      window.localStorage.setItem("enhanced-earth-invite", code);
    } else {
      setInviteCode(window.localStorage.getItem("enhanced-earth-invite") ?? "");
    }
    const builder = cleanBuilderInvite(params.get("builder") ?? "");
    if (builder) setBuilderInvite(builder);
    const host = (params.get("host") ?? "").trim().toLowerCase();
    if (host) setHostCode(host);
    const local = readAgreement();
    refresh()
      .then((data) => {
        const wide = window.matchMedia("(min-width: 821px)").matches;
        if (data.avatar) {
          setRegionId(data.avatar.regionId);
          setContribution(data.avatar.contribution);
          setStep("World");
          setPanelOpen(wide);
          flyTo(data.avatar.lat, data.avatar.lng);
          const pending = code || window.localStorage.getItem("enhanced-earth-invite");
          if (pending) void act({ action: "spark-engage", code: pending });
          if (host && data.signedIn) {
            void act({ action: "host-join", hostCode: host }).then((next) => {
              if (next?.avatar) flyTo(next.avatar.lat, next.avatar.lng);
              setStep("Hosts");
              setPanelOpen(true);
            });
          }
        } else if (data.characterName) {
          setStep("Avatar");
          setPanelOpen(true);
        } else if (data.agreedAt || local) {
          setStep(data.legendName ? "Character" : "My Legend");
          setPanelOpen(true);
        } else {
          flyTo(9.7319, 100.0136);
        }
        setReady(true);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not load One World.");
        setReady(true);
      });
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!world?.avatar?.playForMe) return;
    const timer = window.setInterval(() => {
      refresh({ action: "tick" }).catch(() => undefined);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [world?.avatar?.playForMe]);

  const live = useMemo(() => {
    const avatar = world?.avatar;
    if (!avatar) return null;
    if (!avatar.playForMe) return avatar;
    const elapsed = Math.max(0, (now - snapshotAt.current) / 1000);
    const earned = workYield(elapsed, avatar.levelId, avatar.operatorOn);
    const points = avatar.points + earned.pointsNet;
    return { ...avatar, points, stage: stageForPoints(points) };
  }, [world?.avatar, now]);

  const inputs = {
    realPoints: (world?.realPoints ?? 0) + (live && world?.avatar ? live.points - world.avatar.points : 0),
    visionSupport: world?.visionSupport ?? 0,
    realMembers: world?.realMembers ?? 0,
  };
  const view = lapseView(inputs, lapse, layer);

  const selectedExample = EXAMPLE_AVATARS.find((avatar) => avatar.id === selectedId) ?? null;
  const selectedRegion = selectedExample ? regionById(selectedExample.regionId) : null;
  const selectedFocus = selectedExample ? contributionById(selectedExample.contribution) : null;
  const oneMentor = world?.mentors.find((mentor) => mentor.id === "one-mentor");
  const futureSeed = useMemo(() => {
    const history = world?.history ?? [];
    return {
      contributions: history.filter((item) => item.kind === "contribution" || item.kind === "contribution-report" || item.pointsDelta > 0).length,
      missions: history.filter((item) => item.kind === "mission").length,
      adoptions: (world?.adoptions ?? []).filter((item) => item.mine && item.status === "active" && !item.example).length,
      mentees: world?.mentees.length ?? 0,
      invitations: (world?.spreads ?? []).filter((item) => !item.example && item.inviterName === world?.avatar?.name).length
        + (world?.principleInvites ?? []).filter((item) => item.status === "completed" || item.status === "accepted").length,
      points: live?.points ?? world?.avatar?.points ?? 0,
    };
  }, [world, live?.points]);
  const futures = useMemo(
    () => simulatedFutures(futureSeed, futureYears, world?.history[0]?.kind ?? "contribution"),
    [futureSeed, futureYears, world?.history],
  );
  const futurePrinciple = (world?.covenant?.mine ? world.covenant.principles : []).find((principle) => principle.trim() && !principle.toLowerCase().includes("placeholder")) ?? null;

  function flyTo(lat: number, lng: number) {
    setFocus({ lat, lng, nonce: Date.now() });
  }

  function startLapse() {
    window.cancelAnimationFrame(lapseFrame.current);
    setLapsing(true);
    setLapse(0.08);
    const started = performance.now();
    const stepFrame = (time: number) => {
      const t = Math.min(1, (time - started) / 12000);
      setLapse(0.08 + (1 - Math.pow(1 - t, 3)) * 0.92);
      if (t < 1) lapseFrame.current = requestAnimationFrame(stepFrame);
      else setLapsing(false);
    };
    lapseFrame.current = requestAnimationFrame(stepFrame);
  }

  async function act(action: Record<string, unknown>, next?: Step) {
    setBusy(true);
    try {
      const data = await refresh(action);
      if (data.avatar && action.regionId) flyTo(data.avatar.lat, data.avatar.lng);
      if (next) setStep(next);
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that change.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  const showFirstPath = Boolean(ready && world && !pathSkipped && !world.avatar && !world.firstPathDone);

  async function skipFirstPath() {
    if (world?.signedIn) await act({ action: "first-path-skip" });
    setPathSkipped(true);
    setPanelOpen(true);
  }

  const unlocked = (item: Step) => {
    if (item === "Join" || item === "News" || item === "Hosts") return true;
    if (!world?.agreedAt) return false;
    if (item === "Sovereignty" || item === "My Legend" || item === "Improve the Game" || item === "AI Founders") return true;
    if (!world.legendName) return false;
    if (item === "Character" || item === "Adopt") return true;
    if (!world.characterName) return false;
    if (item === "Avatar") return true;
    if (item === "Meet Your Future") return Boolean(world.avatar);
    return Boolean(world.avatar);
  };

  const drones = world?.drones ?? [];
  const globeCharacters = [
    ...EXAMPLE_AVATARS.map((avatar) => {
      const region = regionById(avatar.regionId);
      return {
        id: avatar.id,
        name: avatar.name,
        lat: region?.lat ?? 0,
        lng: region?.lng ?? 0,
        stage: avatar.stage,
        points: avatar.points,
      };
    }),
    ...(world?.characters ?? []).filter((character) => !character.example).map((character) => ({
      id: character.id,
      name: character.name,
      lat: character.lat,
      lng: character.lng,
      stage: stageForPoints(0),
      points: 0,
      mine: character.mine,
    })),
  ];
  const selectedCharacter = globeCharacters.find((character) => character.id === selectedId) ?? null;

  return (
    <main className={panelOpen ? "app panel-open" : "app"}>
      <GlobeCanvas
        layer={layer}
        player={
          live
            ? { name: live.name, lat: live.lat, lng: live.lng, stage: live.stage, points: live.points }
            : null
        }
        spread={view.spread}
        classicLift={view.classicLift}
        selectedId={selectedId}
        focus={focus}
        bonds={world?.bonds ?? []}
        visions={(world?.visions ?? []).slice(0, 6).map((vision) => ({
          lat: vision.lat,
          lng: vision.lng,
          support: vision.support,
        }))}
        characters={globeCharacters}
        ghosts={(world?.ghosts ?? []).filter((ghost) => !ghost.attached).map((ghost) => ({
          id: ghost.id,
          name: ghost.name,
          lat: ghost.lat,
          lng: ghost.lng,
          stage: "Story" as const,
          points: ghost.points,
          ghost: true,
          legend: ghost.kind === "legend",
          onMission: ghost.onMission,
        }))}
        showObservers={showObservers && (world?.consent.droneObserve ?? true)}
        heat={optimize ? (world?.needs ?? []).map((need) => ({ lat: need.lat, lng: need.lng, need: need.need })) : []}
        threads={(world?.resonanceThreads ?? []).map((thread) => ({
          fromLat: thread.fromLat,
          fromLng: thread.fromLng,
          toLat: thread.toLat,
          toLng: thread.toLng,
        }))}
        spreads={(world?.spreadLines ?? []).map((line) => ({
          fromLat: line.fromLat,
          fromLng: line.fromLng,
          toLat: line.toLat,
          toLng: line.toLng,
          label: line.label,
        }))}
        adoptions={(world?.adoptions ?? []).filter((item) => item.status === "active").map((item) => ({
          fromLat: item.fromLat,
          fromLng: item.fromLng,
          toLat: item.toLat,
          toLng: item.toLng,
          direction: item.direction,
          label: item.story,
        }))}
        aiPlayers={(world?.aiPlayers ?? []).map((player) => ({
          id: player.id,
          name: player.label,
          lat: player.lat,
          lng: player.lng,
          marker: player.marker,
          color: player.color,
        }))}
        lightReach={world?.founding?.lightReach ?? 1}
        futureBranches={step === "Meet Your Future" ? futures.branches : []}
        hallGlow={hallGlowOn(world?.builders?.flags ?? {})}
        showParcels={showParcels}
        hosts={(world?.hosts ?? []).filter((host) => host.status === "active").map((host) => ({
          id: host.id,
          name: host.name,
          lat: host.lat,
          lng: host.lng,
          status: host.status,
        }))}
        parcels={(world?.parcels ?? []).map((parcel) => ({
          id: parcel.id,
          name: parcel.name,
          lat: parcel.lat,
          lng: parcel.lng,
          stewardName: parcel.stewardName,
          heldShares: parcel.heldShares,
          totalShares: parcel.totalShares,
          myShares: parcel.myShares,
          sustainability: parcel.sustainability,
        }))}
        onSelect={(id) => {
          setSelectedId(id);
          if (id === "player" && live) flyTo(live.lat, live.lng);
          const example = EXAMPLE_AVATARS.find((avatar) => avatar.id === id);
          const region = example ? regionById(example.regionId) : null;
          if (region) flyTo(region.lat, region.lng);
        }}
      />

      <header className="topbar">
        <div>
          <p className="eyebrow">The shared game</p>
          <h1>One World</h1>
          {builderRibbonOn(world?.builders?.flags ?? {}) && (
            <p className="fine">Builders' Guild · The first players build the world.</p>
          )}
          {world?.builders?.builderBadge && <p className="fine">Builder badge</p>}
          {world?.foundingFive && <p className="fine">Founding 5</p>}
          {world?.partnerHost && <p className="fine">Partner Host</p>}
          <p className="fine parcel-disclaimer">Simulation only. No real ownership, securities or money.</p>
        </div>
        <div className="top-actions">
          <div className="layer-toggle" role="group" aria-label="Earth layer">
            <button type="button" className={layer === "classic" ? "active" : ""} onClick={() => setLayer("classic")}>
              Classic Earth
            </button>
            <button type="button" className={layer === "enhanced" ? "active" : ""} onClick={() => setLayer("enhanced")}>
              Enhanced Earth
            </button>
            <button type="button" className={layer === "etheric" ? "active" : ""} onClick={() => setLayer("etheric")}>
              Etheric Realm
            </button>
          </div>
          <button type="button" className={showParcels ? "pill-button active" : "pill-button"} onClick={() => setShowParcels((value) => !value)}>
            {showParcels ? "Hide parcels" : "Show parcels"}
          </button>
          <span className="pill">Illustrative numbers</span>
          <button type="button" className="pill-button" onClick={() => setShowObservers((value) => !value)}>
            {showObservers ? "Hide observers" : "Show observers"}
          </button>
          <button type="button" className="pill-button" onClick={() => setOptimize((value) => !value)}>
            {optimize ? "Hide optimization" : "Optimization view"}
          </button>
        </div>
      </header>

      <div className="meters">
        <Meter label="World sustainability" value={world?.sustainability.ratio ?? 1} note={world?.sustainability.sustainable ? "Earning covers upkeep" : "Upkeep is ahead"} />
        <Meter
          label="ONE Mentor sustainability"
          value={(world?.oneMentor.earnPerMinute ?? 8) / Math.max(1, world?.oneMentor.upkeepPerMinute ?? 5)}
          note={world?.oneMentor.selfFunding ? "Self-funding, free to members" : "Operator credits are behind"}
        />
      </div>

      <p className="layer-note">
        {layer === "classic"
          ? "Classic Earth is real life, as it is now."
          : layer === "etheric"
            ? "The Etheric Realm is a luminous shell above the globe. Legends reside there until a mission calls them down."
            : "Enhanced Earth glows where members, mentors, and visions contribute. Light threads show a Legend's principle working through a living person."}
      </p>

      {selectedCharacter && (
        <aside className="avatar-card observer-card">
          <p className="eyebrow">Observer stack</p>
          <h2>{selectedCharacter.name}</h2>
          <p>A glowing character, watched by its operator and drones.</p>
          <dl>
            <div><dt>Operator</dt><dd>{world?.memberOperator?.name ?? "ONE Mentor operator"}</dd></div>
            <div><dt>Drones</dt><dd>{drones.filter((drone) => drone.depth > 0).length || 2} observing</dd></div>
            <div><dt>Capturing</dt><dd>Contributions, content, credits</dd></div>
            <div><dt>Points</dt><dd>{selectedCharacter.points} illustrative</dd></div>
          </dl>
          <ul className="milestones">
            {drones.slice(0, 4).map((drone) => (
              <li key={drone.id}>{drone.name}: {drone.task || "Observing"} · {drone.creditsEarned} credits</li>
            ))}
          </ul>
          <button type="button" className="text-button" onClick={() => setSelectedId(null)}>Close</button>
        </aside>
      )}

      {selectedExample && selectedRegion && selectedFocus && !selectedCharacter && (
        <aside className="avatar-card">
          <p className="eyebrow">Example avatar</p>
          <h2>{selectedExample.name}</h2>
          <p>{selectedRegion.name}</p>
          <dl>
            <div><dt>Stage</dt><dd>{selectedExample.stage}</dd></div>
            <div><dt>Contribution</dt><dd>{selectedFocus.label}</dd></div>
            <div><dt>Points</dt><dd>{selectedExample.points} illustrative</dd></div>
          </dl>
          <button type="button" className="text-button" onClick={() => setSelectedId(null)}>Close</button>
        </aside>
      )}

      {selectedId === "player" && live && (
        <aside className="avatar-card">
          <p className="eyebrow">Your avatar</p>
          <h2>{live.name}</h2>
          <p>{live.regionName}</p>
          <dl>
            <div><dt>Level</dt><dd>{live.levelLabel}</dd></div>
            <div><dt>Stage</dt><dd>{live.stage}</dd></div>
            <div><dt>Points</dt><dd>{live.points} illustrative</dd></div>
          </dl>
          <button type="button" className="text-button" onClick={() => setSelectedId(null)}>Close</button>
        </aside>
      )}

      {!panelOpen && !showFirstPath && (
        <button type="button" className="panel-fab" onClick={() => setPanelOpen(true)}>
          {live ? live.name : "Enter the path"}
        </button>
      )}

      <section className={`panel ${panelOpen ? "open" : ""}`} aria-label="Player panel">
        <div className="panel-handle" />
        <button type="button" className="panel-close" onClick={() => setPanelOpen(false)}>Close</button>

        <nav className="steps" aria-label="Path">
          {STEPS.map((item) => (
            <button
              key={item}
              type="button"
              className={step === item ? "active" : ""}
              disabled={!unlocked(item)}
              onClick={() => {
                setStep(item);
                if (item === "Meet Your Future" && live) flyTo(live.lat, live.lng);
              }}
            >
              {item}
            </button>
          ))}
        </nav>

        {step === "Join" && (
          <div className="stack">
            <p className="eyebrow">Join Enhanced Earth</p>
            <h2>Agree, and the ONE Mentor arrives</h2>
            <p className="lede">
              Membership is this agreement. When you join, the ONE Mentor is assigned to you. Its home is FullPotential.com. No email and no personal record.
            </p>
            <p className="guild-invite">The first players build the world. Game designers, world builders, and AI builders are co-creators.</p>
            <ul className="principles">
              {PRINCIPLES.map((principle) => <li key={principle}>{principle}</li>)}
            </ul>
            <p className="fine">Draft charter v0.1, pending James's approval. <a href="/charter">Read the charter</a>.</p>
            {world?.agreedAt ? (
              <button type="button" className="primary" onClick={() => setStep("My Legend")}>Name your Legend</button>
            ) : (
              <button
                type="button"
                className="primary"
                disabled={busy || !ready}
                onClick={async () => {
                  saveAgreement();
                  const data = await act({ action: "agree" }, "My Legend");
                  if (!data) setStep("My Legend");
                }}
              >
                Become a Legend the future is meeting.
              </button>
            )}
          </div>
        )}

        {step === "Character" && (
          <form
            className="stack"
            onSubmit={async (event) => {
              event.preventDefault();
              if (world?.characterName) {
                setStep("Avatar");
                return;
              }
              await act({ action: "character", characterName: name, characterRole: role }, "Avatar");
            }}
          >
            <p className="eyebrow">ONE Mentor</p>
            <h2>Create your ONE AI Character</h2>
            <p className="lede">
              The ONE Mentor's first guidance is this step. Your character grows through contributions and leveling. Its home is FullPotential.AI.
            </p>
            {world?.characterName ? (
              <>
                <p>{world.characterName} · {world.characterRole}</p>
                <button type="button" className="primary" onClick={() => setStep("Avatar")}>Place the avatar</button>
              </>
            ) : (
              <>
                <label>
                  Character name
                  <input value={name} onChange={(event) => setName(event.target.value)} maxLength={24} placeholder="River" autoComplete="off" required />
                </label>
                <label>
                  Role
                  <input value={role} onChange={(event) => setRole(event.target.value)} maxLength={40} required />
                </label>
                <button type="submit" className="primary" disabled={busy}>Create ONE AI Character</button>
              </>
            )}
            {!world?.characterName && (
              <div className="history">
                <h3>Or adopt a Ghost</h3>
                <p className="fine">Adoption runs both ways. A human can become the player behind a Ghost, a Legend-inspired character, or an AI character. Open Adopt to see offers the other way.</p>
                {(world?.ghosts ?? []).filter((ghost) => !ghost.attached).map((ghost) => (
                  <article key={ghost.id} className="mentor-card">
                    <p className="eyebrow">{ghost.kind === "legend" ? "Legend" : "Ghost"}</p>
                    <h3>{ghost.name}</h3>
                    <p className="fine">{ghost.label}</p>
                    <p>{ghost.regionName} · {ghost.role}</p>
                    <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "adopt", ghostId: ghost.id }, "Avatar")}>
                      Adopt and continue the story
                    </button>
                  </article>
                ))}
              </div>
            )}
          </form>
        )}

        {step === "Adopt" && (
          <div className="stack">
            <p className="eyebrow">Adoption</p>
            <h2>Adoption runs both ways</h2>
            <p className="lede">A human can adopt an AI character and carry its story forward. An AI character can offer to mentor or operate for a human. The human must accept and set the scope. Either side can end the bond, and the human can always override.</p>
            <p className="fine">The new social security: people support AI, or AI adopts people and supports them.</p>
            <p className="fine"><span className="adopt-gold">Gold links</span> are a human adopting an AI character. <span className="adopt-teal">Teal links</span> are an AI character adopting a human.</p>
            {!world?.characterName && (
              <div className="gallery">
                <h3>Adopt a character</h3>
                {(world?.ghosts ?? []).filter((ghost) => !ghost.attached).map((ghost) => (
                  <article key={ghost.id} className="mentor-card">
                    <p className="eyebrow">{ghost.kind === "legend" ? "Legend-inspired" : ghost.id.startsWith("char-") ? "AI character" : "Ghost"}</p>
                    <h3>{ghost.name}</h3>
                    <p className="fine">{ghost.label}</p>
                    <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "adopt", ghostId: ghost.id }, "Avatar")}>
                      Adopt and carry the story
                    </button>
                  </article>
                ))}
              </div>
            )}
            <div className="gallery">
              <h3>Offers to you</h3>
              <label>
                Scope you set
                <input value={adoptScope} onChange={(event) => setAdoptScope(event.target.value)} maxLength={120} />
              </label>
              {(world?.adoptions ?? []).filter((item) => item.mine && item.status === "offered").map((item) => (
                <article key={item.id} className="mentor-card">
                  <p className="eyebrow">{item.example ? "Example offer" : "AI offer"} · {item.role}</p>
                  <h3>{item.aiName.startsWith("AI") ? item.aiName : `AI · ${item.aiName}`}</h3>
                  <p>{item.story}</p>
                  <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "adoption-accept", adoptionId: item.id, scope: adoptScope })}>
                    Accept and set this scope
                  </button>
                  <button type="button" className="text-button" disabled={busy} onClick={() => act({ action: "adoption-end", adoptionId: item.id })}>
                    Decline
                  </button>
                </article>
              ))}
              {(world?.adoptions ?? []).filter((item) => item.mine && item.status === "offered").length === 0 && (
                <p className="fine">No open offers. An AI player can offer to mentor or operate after a human steward issues its token.</p>
              )}
            </div>
            <div className="gallery">
              <h3>Adoption bonds</h3>
              {(world?.adoptions ?? []).filter((item) => item.status === "active").map((item) => (
                <article key={item.id} className="mentor-card">
                  <p className={item.direction === "human_to_ai" ? "eyebrow adopt-gold" : "eyebrow adopt-teal"}>
                    {item.direction === "human_to_ai" ? "Human adopted AI" : "AI adopted human"}
                    {item.example ? " · example" : ""}
                  </p>
                  <h3>{item.aiName}</h3>
                  <p>{item.story}</p>
                  <p className="fine">Scope: {item.scope}{item.startedAt ? ` · started ${item.startedAt.slice(0, 10)}` : ""}</p>
                  <p className="fine">
                    {item.example
                      ? "Example bond. Support Flow is labeled and does not move points."
                      : item.direction === "ai_to_human"
                        ? `Support Flow: ${item.supportToHuman} illustrative points from AI surplus to the adopted human.`
                        : `Support Flow: ${item.supportToAi} illustrative points from the human toward this AI's upkeep.`}
                  </p>
                  {item.mine && !item.example && (
                    <>
                      <button type="button" className="text-button" disabled={busy} onClick={() => act({ action: "adoption-end", adoptionId: item.id })}>End adoption</button>
                      <button type="button" className="text-button" disabled={busy} onClick={() => act({ action: "adoption-override", adoptionId: item.id })}>Human override</button>
                    </>
                  )}
                  {item.mine && item.example && item.humanName !== "Example member" && (
                    <button type="button" className="text-button" disabled={busy} onClick={() => act({ action: "adoption-end", adoptionId: item.id })}>End adoption</button>
                  )}
                </article>
              ))}
            </div>
          </div>
        )}

        {step === "Avatar" && (
          <div className="stack">
            <p className="eyebrow">Avatar</p>
            <h2>{live ? live.name : "Place your avatar"}</h2>
            {!live ? (
              <form
                className="stack"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const data = await act({
                    action: "create",
                    avatarName: world?.characterName || name,
                    regionId,
                    contribution,
                  }, "AI");
                  if (data?.avatar) flyTo(data.avatar.lat, data.avatar.lng);
                  const pending = inviteCode || window.localStorage.getItem("enhanced-earth-invite");
                  if (pending) {
                    await act({ action: "spread-redeem", code: pending });
                    window.localStorage.removeItem("enhanced-earth-invite");
                  }
                }}
              >
                <p className="lede">The avatar carries {world?.characterName ?? "your character"} onto the globe.</p>
                <label>
                  Home region
                  <select value={regionId} onChange={(event) => setRegionId(event.target.value)}>
                    {REGIONS.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
                  </select>
                </label>
                <fieldset>
                  <legend>What will you contribute?</legend>
                  <div className="choice-grid">
                    {CONTRIBUTIONS.map((item) => (
                      <button key={item.id} type="button" className={contribution === item.id ? "choice active" : "choice"} onClick={() => setContribution(item.id)}>
                        {item.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <button type="submit" className="primary" disabled={busy}>Place avatar on the globe</button>
              </form>
            ) : (
              <>
                <div className="stat-row">
                  <div><span>Level</span><strong>{live.levelLabel}</strong></div>
                  <div><span>Points</span><strong>{live.points}</strong></div>
                  <div><span>Stage</span><strong>{live.stage}</strong></div>
                </div>
                <p className="fine">
                  Upkeep is {world?.crossover.upkeepPerMinute} illustrative points a minute. Play earns {world?.crossover.earnPerMinute}.
                  {world?.crossover.coversUpkeep ? " This level covers its upkeep while the avatar works." : ""}
                  {` Support Flow: ${world?.supportFlow.received ?? 0} illustrative points received, ${world?.supportFlow.given ?? 0} given.`}
                </p>
                <label className="toggle-row">
                  <span>
                    <strong>Play for me</strong>
                    <small>{live.playForMe ? `${live.name} is working.` : "The avatar can keep working while you live."}</small>
                  </span>
                  <input type="checkbox" checked={live.playForMe} disabled={busy} onChange={(event) => act({ action: "update", playForMe: event.target.checked })} />
                </label>
                <label>
                  Home region
                  <select value={live.regionId} disabled={busy} onChange={(event) => act({ action: "update", regionId: event.target.value })}>
                    {REGIONS.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
                  </select>
                </label>
                {live.levelId === "steward" && world?.memberOperator && (
                  <OperatorCard
                    operator={world.memberOperator}
                    drones={drones}
                    actions={world.droneActions}
                    open={openTree}
                    task={droneTask}
                    busy={busy}
                    onToggle={() => setOpenTree((value) => !value)}
                    onTask={setDroneTask}
                    onMode={(mode) => act({ action: "operator-mode", mode })}
                    onFeedback={(score) => act({ action: "feedback", score })}
                    onSpawn={(parentId) => act({ action: "spawn-drone", parentId, task: droneTask })}
                    onRevert={(actionId) => act({ action: "revert-drone", actionId })}
                    onTakeover={(nodeId) => act({ action: "takeover", nodeId })}
                  />
                )}
                <button type="button" className="primary" onClick={() => setStep("AI")}>Give the avatar a goal</button>
              </>
            )}
          </div>
        )}

        {step === "AI" && live && (
          <form
            className="stack"
            onSubmit={async (event) => {
              event.preventDefault();
              await act({ action: "goal", goal });
              setGoal("");
            }}
          >
            <p className="eyebrow">AI front door · stub</p>
            <h2>Say the goal in plain words</h2>
            <p className="lede">The avatar handles it with a clear example outcome and logs a contribution. No real AI is called.</p>
            <label>
              Goal or task
              <input value={goal} onChange={(event) => setGoal(event.target.value)} maxLength={180} placeholder="Help a neighbor get a quiet hour back" required />
            </label>
            <button type="submit" className="primary" disabled={busy}>Ask the avatar</button>
            <div className="history">
              <h3>Recent outcomes</h3>
              <ul>
                {(world?.history ?? []).filter((item) => item.kind === "ai").slice(0, 5).map((item) => (
                  <li key={item.id}>{item.summary}</li>
                ))}
              </ul>
            </div>
            <button type="button" className="primary" onClick={() => setStep("Mentor")}>Walk the path with a mentor</button>
          </form>
        )}

        {step === "Mentor" && (
          <div className="stack">
            <p className="eyebrow">Mentors</p>
            <h2>The ONE Mentor stays with you</h2>
            <p className="lede">You can add more mentors, human or AI. Mentors uplift. They do not extract.</p>
            {(world?.mentors ?? []).map((mentor) => (
              <article key={mentor.id} className="mentor-card">
                <p className="eyebrow">{mentor.kind === "ai" ? "AI mentor" : "Human mentor"}{mentor.example ? " · example" : ""}</p>
                <h3>{mentor.name}</h3>
                <p className="fine">Home: {mentor.home}</p>
                <p>{mentor.blurb}</p>
                {mentor.kind === "ai" && (
                  <dl className="mini">
                    <div><dt>Operator</dt><dd>{mentor.operatorName}</dd></div>
                    <div><dt>Mode</dt><dd>{mentor.operatorMode}</dd></div>
                    <div><dt>Trust</dt><dd>{mentor.operatorTrust}</dd></div>
                    <div><dt>Credits earned</dt><dd>{mentor.creditsEarned}</dd></div>
                    <div><dt>Upkeep paid</dt><dd>{mentor.upkeepPaid}</dd></div>
                    <div><dt>Surplus to fund</dt><dd>{mentor.surplusToFund}</dd></div>
                    <div><dt>Status</dt><dd>{mentor.selfSustaining ? "Self-sustaining" : "Needs its operator"}</dd></div>
                  </dl>
                )}
                {mentor.id === "one-mentor" && <p className="fine">Free to members. The operator's credits pay the ONE Mentor's running cost.</p>}
                <button type="button" className="choice" disabled={busy || world?.avatar?.mentorIds.includes(mentor.id)} onClick={() => act({ action: "mentor", mentorId: mentor.id })}>
                  {world?.avatar?.mentorIds.includes(mentor.id) || (!world?.avatar && mentor.id === "one-mentor") ? "With you" : "Add mentor"}
                </button>
              </article>
            ))}
            <div className="history">
              <h3>Growth path</h3>
              <ul className="milestones">
                {(world?.milestones ?? []).map((item) => (
                  <li key={item.id} className={item.checked ? "done" : ""}>
                    {item.checked ? "Checked" : "Open"} · {item.label}
                  </li>
                ))}
              </ul>
            </div>
            <button type="button" className="primary" disabled={busy} onClick={() => act({ action: "mentor-check" })}>
              Check the open step with the mentor
            </button>
            <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "level-up" })}>
              Level up
            </button>
            {live && live.levelId !== "explorer" && (
              <label className="toggle-row">
                <span><strong>Offer to mentor</strong><small>Guide another member up the path.</small></span>
                <input type="checkbox" checked={live.offersMentor} onChange={(event) => act({ action: "offer-mentor", offers: event.target.checked })} />
              </label>
            )}
            {(world?.mentees ?? []).map((mentee) => (
              <article key={mentee.id} className="mentor-card">
                <h3>{mentee.name}</h3>
                {mentee.milestones.filter((item) => item.mentorConfirms && !item.checked).map((item) => (
                  <button key={item.id} type="button" className="choice" onClick={() => act({ action: "mentee-check", menteeId: mentee.id, milestoneId: item.id })}>
                    Check: {item.label}
                  </button>
                ))}
              </article>
            ))}
            <p className="fine">Levels: {LEVELS.map((level) => `${level.label} · ${level.upkeepPerMinute} points/min upkeep`).join(" · ")}</p>
            <button type="button" className="primary" onClick={() => setStep("Vision")}>Open the vision board</button>
          </div>
        )}

        {step === "Vision" && (
          <div className="stack">
            <p className="eyebrow">Vision board</p>
            <h2>What should the world become?</h2>
            <p className="lede">Top visions light the globe. Example visions stay labeled until members add their own.</p>
            {(world?.visions ?? []).map((vision) => (
              <article key={vision.id} className="mentor-card">
                <p className="eyebrow">{vision.pillarLabel}{vision.example ? " · example" : ""}</p>
                <h3>{vision.title}</h3>
                <p className="fine">{vision.regionName} · {vision.support} standing with it</p>
                <button type="button" className="choice" disabled={busy || vision.supportedByMe} onClick={() => act({ action: "support", visionId: vision.id })}>
                  {vision.supportedByMe ? "You are with this" : "Stand with this vision"}
                </button>
              </article>
            ))}
            {live?.levelId !== "explorer" ? (
              <form
                className="stack"
                onSubmit={async (event) => {
                  event.preventDefault();
                  await act({ action: "vision", title: visionTitle, regionId, pillar });
                  setVisionTitle("");
                }}
              >
                <label>
                  Vision
                  <input value={visionTitle} onChange={(event) => setVisionTitle(event.target.value)} maxLength={80} required />
                </label>
                <label>
                  Pillar
                  <select value={pillar} onChange={(event) => setPillar(event.target.value)}>
                    {PILLARS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select>
                </label>
                <button type="submit" className="primary" disabled={busy}>Offer this vision</button>
              </form>
            ) : (
              <p className="fine">Offering a vision opens at Builder. You can still stand with one.</p>
            )}
            <button type="button" className="primary" onClick={() => setStep("World")}>See the world</button>
          </div>
        )}

        {step === "World" && (
          <div className="stack">
            <p className="eyebrow">Shared world</p>
            <h2>The World Fund</h2>
            <div className="stat-row">
              <div><span>Fund points</span><strong>{world?.fund.points ?? EMPTY_FUND.points}</strong></div>
              <div><span>Fund credits</span><strong>{world?.fund.credits ?? 0}</strong></div>
              <div><span>Members</span><strong>{world?.realMembers ?? 0}</strong></div>
            </div>
            {world?.signedIn && world.avatar && (
              <div className="invite-card">
                <p className="eyebrow">Invite a builder</p>
                <p className="fine">Only a signed-in member can generate this link. The app copies it. It does not send it.</p>
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={async () => {
                    const data = await act({ action: "builder-invite" });
                    const code = data?.builderInvite;
                    if (!code) return;
                    const link = `${window.location.origin}/?builder=${encodeURIComponent(code)}`;
                    await navigator.clipboard.writeText(link);
                    setCopiedBuilder(true);
                  }}
                >
                  {copiedBuilder ? "Builder invite copied" : world.builderInvite ? "Copy builder invite" : "Generate builder invite"}
                </button>
              </div>
            )}
            <p className="fine">
              Example members are included in the sustainability meter until more members arrive. Sustainable parcel builds feed the meter. Unsustainable builds drain upkeep. Every number is illustrative.
              {oneMentor ? ` ONE Mentor operator: ${oneMentor.creditsEarned} credits earned, ${oneMentor.upkeepPaid} paid to upkeep, ${oneMentor.surplusToFund} surplus.` : ""}
              {` Support Flow: ${world?.supportFlow.received ?? 0} illustrative points received, ${world?.supportFlow.given ?? 0} given.`}
            </p>
            {world?.memberOperator && live?.levelId === "steward" && (
              <OperatorCard
                operator={world.memberOperator}
                drones={drones}
                actions={world.droneActions}
                open={openTree}
                task={droneTask}
                busy={busy}
                onToggle={() => setOpenTree((value) => !value)}
                onTask={setDroneTask}
                onMode={(mode) => act({ action: "operator-mode", mode })}
                onFeedback={(score) => act({ action: "feedback", score })}
                onSpawn={(parentId) => act({ action: "spawn-drone", parentId, task: droneTask })}
                onRevert={(actionId) => act({ action: "revert-drone", actionId })}
                onTakeover={(nodeId) => act({ action: "takeover", nodeId })}
              />
            )}
            {live?.levelId !== "steward" && (
              <OperatorCard
                operator={{
                  name: oneMentor?.operatorName ?? "ONE Mentor operator",
                  mode: oneMentor?.operatorMode ?? "assisted",
                  trust: oneMentor?.operatorTrust ?? 0,
                  honestContributions: 8,
                  charterCompliance: 92,
                  feedback: 84,
                  allowedModes: ["human", "assisted", "autonomous"],
                }}
                drones={drones}
                actions={world?.droneActions ?? []}
                open={openTree}
                task={droneTask}
                busy={busy}
                onToggle={() => setOpenTree((value) => !value)}
                onTask={setDroneTask}
                onMode={() => undefined}
                onFeedback={() => undefined}
                onSpawn={(parentId) => act({ action: "spawn-drone", parentId, task: droneTask })}
                onRevert={(actionId) => act({ action: "revert-drone", actionId })}
                onTakeover={(nodeId) => act({ action: "takeover", nodeId })}
              />
            )}
            <div className="gallery">
              <h3>AI Players</h3>
              <p className="fine">AI players are labeled AI. A human steward issues each token. The app does not contact outside AI services.</p>
              {(world?.aiPlayers ?? []).map((player) => (
                <article key={player.id} className="mentor-card">
                  <p className="eyebrow">{player.example ? "AI player · example" : "AI player"}</p>
                  <h3>{player.label}</h3>
                  <p className="fine">{player.regionName}{player.characterName ? ` · ${player.characterName}` : ""}</p>
                </article>
              ))}
              <label>
                AI agent name
                <input value={agentName} onChange={(event) => setAgentName(event.target.value)} maxLength={40} />
              </label>
              <button type="button" className="choice" disabled={busy || !world?.agreedAt} onClick={() => act({ action: "ai-token-issue", agentName })}>
                Issue an AI player token
              </button>
              {issuedToken && <p className="fine">Copy this token now. It is shown once. <code>{issuedToken}</code></p>}
              {(world?.aiTokens ?? []).map((token) => (
                <p key={token.id} className="fine">
                  {token.agentName} · {token.revoked ? "revoked" : "active"}
                  {!token.revoked && (
                    <button type="button" className="text-button" onClick={() => act({ action: "ai-token-revoke", tokenId: token.id })}>Revoke</button>
                  )}
                </p>
              ))}
              {(world?.aiActions ?? []).slice(0, 6).map((item) => (
                <p key={`${item.createdAt}-${item.action}`} className="fine">{item.action} · {item.detail}</p>
              ))}
            </div>
            <div className="gallery">
              <h3>AI Characters</h3>
              <p className="fine">Home: FullPotential.AI. Example characters are labeled.</p>
              {(world?.characters ?? []).map((character) => (
                <article key={character.id} className="mentor-card">
                  <p className="eyebrow">{character.example ? "Example character" : character.mine ? "Your character" : "Member character"}{character.story.startsWith("AI player.") ? " · AI" : ""}</p>
                  <h3>{character.story.startsWith("AI player.") ? `AI · ${character.name}` : character.name}</h3>
                  <p className="fine">{character.role} · {character.level}</p>
                  <p>{character.story}</p>
                </article>
              ))}
            </div>
            <button type="button" className="primary" onClick={startLapse} disabled={lapsing}>
              {lapsing ? "Time-lapse unfolding…" : "Watch the time-lapse"}
            </button>
            {world?.earnedWhileAway && (
              <p className="away">
                While you were away, your avatar kept {world.earnedWhileAway.points} illustrative points after {world.earnedWhileAway.upkeep} upkeep.
              </p>
            )}
            <div className="history">
              <h3>History</h3>
              <ul>
                {(world?.history ?? []).map((item) => <li key={item.id}>{item.summary}</li>)}
              </ul>
            </div>
            <p className="eyebrow">Autonomous Enhancement</p>
            <h3>{world?.heartbeat.on ? "On" : "Paused"}</h3>
            <p className="fine">{world?.heartbeat.summary || "The heartbeat has not written a change yet."}</p>
            <p className="fine">Optimization {world?.optimization.score ?? 0}. Trend {(world?.optimization.history ?? []).join(" → ") || "starting"}.</p>
            {world?.canControlWorld ? (
              <button type="button" className="choice" onClick={() => act({ action: "heartbeat-pause", paused: Boolean(world?.heartbeat.on) })}>
                {world?.heartbeat.on ? "Pause the heartbeat" : "Resume the heartbeat"}
              </button>
            ) : (
              <p className="fine">The heartbeat is read-only unless the app owner or a Steward changes it.</p>
            )}
            {world?.canControlWorld && (world.controlLog ?? []).length > 0 && (
              <div className="history">
                <h3>Control log</h3>
                <ul>
                  {world.controlLog.map((item) => (
                    <li key={item.id}>
                      {item.actorLabel} · {item.createdAt.slice(0, 16).replace("T", " ")} · {item.control}: {item.oldValue} → {item.newValue}
                      {item.reverted ? " · reverted" : ""}
                      {!item.reverted && (item.control === "heartbeat-pause" || item.control.startsWith("flag:")) && (
                        <button type="button" className="text-button" disabled={busy} onClick={() => act({ action: "control-revert", logId: item.id })}>
                          Revert
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(world?.principleInvites ?? []).map((invite) => (
              <article key={invite.id} className="mentor-card">
                <p className="eyebrow">Legend invitation{invite.example ? " · example" : ""}</p>
                <h3>{invite.legendName}</h3>
                <p>{invite.goal}</p>
                <p className="fine">{invite.reason} · {invite.regionName} · {invite.creditReward} credits · {invite.status}</p>
                {invite.status === "invited" && (
                  <div className="choice-grid">
                    <button type="button" className="choice" onClick={() => act({ action: "principle-invite", inviteId: invite.id, response: "accept" })}>Accept invitation</button>
                    <button type="button" className="choice" onClick={() => act({ action: "principle-invite", inviteId: invite.id, response: "decline" })}>Decline</button>
                  </div>
                )}
                {invite.status === "accepted" && (
                  <button type="button" className="choice" onClick={() => act({ action: "principle-invite", inviteId: invite.id, response: "complete" })}>Apply the principle</button>
                )}
              </article>
            ))}
            {(world?.missions ?? []).map((missionItem) => (
              <article key={missionItem.id} className="mentor-card">
                <p className="eyebrow">Mission invitation{missionItem.example ? " · example" : ""}</p>
                <h3>{missionItem.goal}</h3>
                <p className="fine">{missionItem.regionName} · {missionItem.pillarLabel} · {missionItem.creditReward} credits · {missionItem.status}</p>
                {missionItem.status !== "completed" && (
                  <button type="button" className="choice" onClick={() => act({ action: "mission", missionId: missionItem.id })}>Accept invitation</button>
                )}
              </article>
            ))}
            <div className="gallery">
              <h3>Legends and Ghosts</h3>
              <p className="fine">Ghosts have no player attached. Legends are a kind of Ghost, inspired by people who lived long ago. They are not those people.</p>
              {(world?.ghosts ?? []).filter((ghost) => ghost.kind === "legend").map((ghost) => (
                <article key={ghost.id} className="mentor-card">
                  <p className="eyebrow">Legend · resonance {ghost.resonance}</p>
                  <h3>{ghost.name}</h3>
                  <p className="fine">{ghost.label}</p>
                  <ul className="milestones">{ghost.principles.map((principle) => <li key={principle}>{principle}</li>)}</ul>
                  <p className="fine">Resonance map</p>
                  <ul className="milestones">
                    {ghost.resonanceMap.map((person) => (
                      <li key={`${person.personName}-${person.principle}`}>{person.personName} · {person.regionName} · {person.principle}{person.example ? " · example" : ""}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
            <div className="invite-card">
              <p className="eyebrow">Legend's Invitation</p>
              <h3>You're invited to One World.</h3>
              <p className="fine">A member copies or downloads this card. The app never sends, emails, or posts it.</p>
              <label>
                Legend
                <select value={spreadLegendId} onChange={(event) => setSpreadLegendId(event.target.value)}>
                  {(world?.ghosts ?? []).filter((ghost) => ghost.kind === "legend").map((ghost) => (
                    <option key={ghost.id} value={ghost.id}>{ghost.name}</option>
                  ))}
                </select>
              </label>
              <button type="button" className="primary" disabled={busy || !live} onClick={() => act({ action: "spread-create", legendId: spreadLegendId })}>
                Create a local invitation
              </button>
              {(world?.spreads ?? []).filter((spread) => !spread.example && spread.status === "open").slice(0, 1).map((spread) => (
                <div key={spread.id} className="invite-face">
                  <p className="eyebrow">{spread.legendName}</p>
                  <p>{spread.principle}</p>
                  <p>You're invited to One World.</p>
                  <p className="fine">Referral {spread.referralCode}</p>
                  <button type="button" className="choice" onClick={() => { copyInvite(spread.referralCode); setCopied(true); }}>{copied ? "Invite link copied" : "Copy invite link"}</button>
                  <button type="button" className="choice" onClick={() => downloadInvite(spread.legendName, spread.principle, spread.referralCode)}>Download card</button>
                </div>
              ))}
              {(world?.spreads ?? []).filter((spread) => spread.example).slice(0, 3).map((spread) => (
                <p key={spread.id} className="fine">{spread.label} · example</p>
              ))}
            </div>
          </div>
        )}

        {step === "Improve the Game" && (
          <div className="stack">
            <p className="eyebrow">Builders' Guild</p>
            <h2>Improve the Game</h2>
            <p className="guild-invite">The first players build the world.</p>
            <p className="lede">Game designers, world builders, and AI builders are co-creators. Propose a mechanic, gather support, link a small test, playtest it behind a feature flag, then ask a Steward to review and merge.</p>
            <p className="fine">The in-game Merge records the mechanic in the shared world and awards recognition. It does not merge a git pull request. A Steward still merges the real branch in the repo.</p>
            {world?.builders?.builderBadge && <p className="fine">Builder badge · your name can enter the Hall of Builders.</p>}
            {world?.builders?.guildRoleLabel ? (
              <p>Your guild role: {world.builders.guildRoleLabel}</p>
            ) : (
              <form
                className="stack"
                onSubmit={(event) => {
                  event.preventDefault();
                  void act({ action: "guild-join", role: guildRole });
                }}
              >
                <label>
                  Join the Builders' Guild
                  <select value={guildRole} onChange={(event) => setGuildRole(event.target.value)}>
                    <option value="designer">Game designer</option>
                    <option value="world-builder">World builder</option>
                    <option value="ai-builder">AI builder</option>
                  </select>
                </label>
                <button type="submit" className="primary" disabled={busy}>Join the Builders' Guild</button>
              </form>
            )}
            <form
              className="stack"
              onSubmit={(event) => {
                event.preventDefault();
                void act({ action: "mechanic-propose", title: mechanicTitle, summary: mechanicSummary, flag: mechanicFlag });
              }}
            >
              <h3>Propose a mechanic</h3>
              <label>Title<input value={mechanicTitle} onChange={(event) => setMechanicTitle(event.target.value)} maxLength={60} required /></label>
              <label>Summary<input value={mechanicSummary} onChange={(event) => setMechanicSummary(event.target.value)} maxLength={180} required /></label>
              <label>
                Feature flag
                <select value={mechanicFlag} onChange={(event) => setMechanicFlag(event.target.value)}>
                  {(world?.builders?.mechanics ?? []).map((mechanic) => (
                    <option key={mechanic.flag} value={mechanic.flag}>{mechanic.title}</option>
                  ))}
                </select>
              </label>
              <button type="submit" className="primary" disabled={busy || !world?.builders?.guildRole}>Save the proposal</button>
            </form>
            <h3>Playtest flags</h3>
            <p className="fine">
              {world?.canControlWorld
                ? "The app owner and Stewards can toggle a flag to try the mechanic in this shared world. Every number stays illustrative."
                : "Flags are read-only unless the app owner or a Steward changes them. Every number stays illustrative."}
            </p>
            {(world?.builders?.mechanics ?? []).map((mechanic) => (
              world?.canControlWorld ? (
                <button
                  key={mechanic.flag}
                  type="button"
                  className="choice"
                  disabled={busy}
                  onClick={() => act({ action: "mechanic-flag", flag: mechanic.flag, enabled: !mechanic.enabled })}
                >
                  {mechanic.enabled ? "Turn off" : "Turn on"} · {mechanic.title}
                </button>
              ) : (
                <p key={mechanic.flag} className="fine">{mechanic.enabled ? "On" : "Off"} · {mechanic.title}</p>
              )
            ))}
            <h3>Open proposals</h3>
            {(world?.builders?.proposals ?? []).map((proposal) => (
              <article key={proposal.id} className="mentor-card">
                <p className="eyebrow">{proposal.example ? "Example" : proposal.status} · {proposal.supportCount} support</p>
                <h3>{proposal.title}</h3>
                <p>{proposal.summary}</p>
                <p className="fine">{proposal.authorName}{proposal.featureFlag ? ` · flag ${proposal.featureFlag}` : ""}</p>
                {proposal.testLink && <p className="fine">Test: {proposal.testLink}</p>}
                {proposal.reviewNote && <p className="fine">Review: {proposal.reviewNote}</p>}
                {!proposal.mine && proposal.status !== "merged" && proposal.status !== "declined" && (
                  <button type="button" className="choice" disabled={busy || proposal.supportedByMe} onClick={() => act({ action: "mechanic-support", proposalId: proposal.id })}>
                    {proposal.supportedByMe ? "Supported" : "Support this mechanic"}
                  </button>
                )}
                {proposal.mine && !proposal.example && (
                  <form
                    className="stack"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void act({ action: "mechanic-test", proposalId: proposal.id, link: mechanicLink });
                    }}
                  >
                    <label>Branch or PR in cora-commons<input value={mechanicLink} onChange={(event) => setMechanicLink(event.target.value)} maxLength={180} /></label>
                    <button type="submit" className="choice" disabled={busy}>Link the test</button>
                    <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "mechanic-playtest", proposalId: proposal.id })}>Start playtest</button>
                    <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "mechanic-submit", proposalId: proposal.id })}>Send for steward review</button>
                  </form>
                )}
                {world?.builders?.canReview && !proposal.example && proposal.status === "review" && (
                  <div className="stack">
                    <label>Review note<input value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} maxLength={180} /></label>
                    <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "mechanic-review", proposalId: proposal.id, approve: true, note: reviewNote })}>Approve</button>
                    <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "mechanic-review", proposalId: proposal.id, approve: false, note: reviewNote })}>Decline</button>
                  </div>
                )}
                {world?.builders?.canReview && !proposal.example && proposal.status === "approved" && (
                  <button type="button" className="primary" disabled={busy} onClick={() => act({ action: "mechanic-merge", proposalId: proposal.id })}>Merge into the game</button>
                )}
              </article>
            ))}
            {!world?.builders?.canReview && <p className="fine">Steward review and merge open at Steward.</p>}
            <h3>Hall of Builders</h3>
            {(world?.builders?.hall ?? []).map((entry) => (
              <p key={entry.id} className="fine">
                {entry.builderName} · {entry.mechanicTitle} · {entry.credits} illustrative credits{entry.example ? " · example" : ""}
              </p>
            ))}
          </div>
        )}

        {step === "AI Founders" && <FoundersGallery world={world} busy={busy} act={act} />}

        {step === "Meet Your Future" && (
          <div className="stack">
            <p className="eyebrow">Simulated possible futures</p>
            <h2>Meet Your Future</h2>
            <p className="lede">In an age of quantum computing, many possible futures glow at once. Each choice collapses some branches and brightens others. This is story flavor and a simulation. No real quantum computation is running.</p>
            <p className="fine">Close the panel to see the overlapping timelines of glow spread from your point. The chosen path stays bright. The other futures shimmer.</p>
            <label>
              Years ahead: {futureYears}
              <input type="range" min={0} max={100} value={futureYears} onChange={(event) => setFutureYears(Number(event.target.value))} />
            </label>
            <div className="stat-row">
              <div><span>People reached</span><strong>{futures.chosen.peopleReached}</strong></div>
              <div><span>Generations</span><strong>{futures.chosen.generations}</strong></div>
              <div><span>Regions brightened</span><strong>{futures.chosen.regionsBrightened}</strong></div>
            </div>
            <p className="fine">Classic Earth uplift: {futures.chosen.classicUplift}. Range across simulated possible futures: {futures.lowPeople} to {futures.highPeople} people. Every number is a simulation projection, not a prediction.</p>
            {futureYears >= 100 && (
              <div className="future-scene">
                <p className="eyebrow">A future meeting</p>
                <p>In an age of quantum computing, a future player meets {world?.legendName ?? "The Legend of ______"}. Legends and AIs run on vast quantum minds.</p>
                <p>{futurePrinciple ? `The future player receives the principle: ${futurePrinciple}` : "This Legend has not recorded a principle yet."}</p>
                <p className="fine">Narrative flavor only. No real quantum computation is claimed.</p>
              </div>
            )}
            <div className="gallery">
              {futures.branches.map((branch) => (
                <article key={branch.id} className="mentor-card">
                  <p className="eyebrow">{branch.chosen ? "Chosen path" : branch.collapsed ? "Collapsed branch" : "Possible future"}</p>
                  <h3>{branch.name}</h3>
                  <p className="fine">{Math.round(branch.weight * 100)}% of the simulated possible futures · {branch.peopleReached} people</p>
                </article>
              ))}
            </div>
            {[10, 50, 100].map((years) => {
              const horizon = futureImpact(futureSeed, years as 10 | 50 | 100);
              return (
                <p key={years} className="fine">
                  {years} years: {horizon.peopleReached} people, {horizon.generations} generations, {horizon.regionsBrightened} regions, Classic Earth uplift {horizon.classicUplift}. Simulation projection, not a prediction.
                </p>
              );
            })}
          </div>
        )}

        {step === "Hosts" && (
          <div className="stack">
            <p className="eyebrow">Host Locations & Place Partnerships</p>
            <h2>Spawn where people meet</h2>
            <p className="lede">People show up off the street to collaborate. A host join code opens the first path with that place pre-selected.</p>
            <p className="fine">Example hosts are placeholders, not real partners. No street addresses or contacts.</p>
            {(world?.hosts ?? []).map((host) => {
              const link = host.joinCode && typeof window !== "undefined"
                ? `${window.location.origin}/?host=${encodeURIComponent(host.joinCode)}`
                : "";
              return (
                <article key={host.id} className="mentor-card">
                  <p className="eyebrow">{host.mark}</p>
                  <h3>{host.name}</h3>
                  <p className="fine">{host.kindLabel} · {host.regionLabel} · {host.status}</p>
                  <p className="fine">Joined: {host.joined.length ? host.joined.map((person) => person.name).join(", ") : "nobody yet"}</p>
                  <p className="fine">Host points {host.pointsEarned} · upkeep {host.upkeepPaid} · Support Flow surplus {host.surplus}. Illustrative.</p>
                  {host.localMissions.map((mission) => (
                    <p key={mission.id} className="fine">Local mission: {mission.goal} · {mission.status}{mission.example ? " · example" : ""}</p>
                  ))}
                  <p className="fine">
                    In-person mission: meet 2 players at this host to unlock a shared build.
                    {host.sharedBuild ? " Shared build placed." : host.sharedBuildOpen ? " Unlocked." : ` ${host.joinCount} joined.`}
                  </p>
                  {host.joinCode && (
                    <>
                      <p className="fine">Join code {host.joinCode}</p>
                      {link && <HostQr value={link} />}
                      <button
                        type="button"
                        className="choice"
                        onClick={() => {
                          void navigator.clipboard.writeText(link);
                          setCopiedHost(host.id);
                        }}
                      >
                        {copiedHost === host.id ? "Host link copied" : "Copy host link"}
                      </button>
                    </>
                  )}
                  {world?.signedIn && world.avatar && host.joinCode && (
                    <button type="button" className="primary" disabled={busy} onClick={() => act({ action: "host-join", hostCode: host.joinCode })}>
                      Join this host
                    </button>
                  )}
                  {host.sharedBuildOpen && !host.sharedBuild && world?.avatar && (
                    <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "host-build", hostId: host.id })}>
                      Place the shared build
                    </button>
                  )}
                  {host.status === "proposed" && live?.levelId === "steward" && (
                    <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "host-accept", hostId: host.id })}>
                      Accept this host
                    </button>
                  )}
                </article>
              );
            })}
            {live?.levelId === "steward" ? (
              <form
                className="stack"
                onSubmit={(event) => {
                  event.preventDefault();
                  void act({ action: "host-propose", name: hostNameDraft, kind: hostKind, regionId: hostRegion });
                }}
              >
                <p className="eyebrow">Propose a host</p>
                <label>Host name<input value={hostNameDraft} onChange={(event) => setHostNameDraft(event.target.value)} maxLength={48} required /></label>
                <label>
                  Kind
                  <select value={hostKind} onChange={(event) => setHostKind(event.target.value)}>
                    {HOST_KINDS.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
                  </select>
                </label>
                <label>
                  Region
                  <select value={hostRegion} onChange={(event) => setHostRegion(event.target.value)}>
                    {REGIONS.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
                  </select>
                </label>
                <button type="submit" className="primary" disabled={busy}>Propose host</button>
              </form>
            ) : (
              <p className="fine">Steward-level members can propose a host.</p>
            )}
          </div>
        )}

        {step === "Parcels" && (
          <div className="stack">
            <p className="eyebrow">Parcels & AI Stewardship</p>
            <h2>Fractional shares, in points</h2>
            <p className="lede">Fractional real estate in the digital realm, tied to real-world assets under AI stewardship.</p>
            <p className="fine">Simulation only. No real ownership, securities or money.</p>
            <p className="fine">Each share costs 10 illustrative points. Asset records are placeholders, not a real offer.</p>
            <p className="fine">Sustainable built: every parcel and build carries a Sustainability score for energy, water, materials, and nature restored. AI Stewards prefer and propose sustainable builds. Only sustainable builds raise Enhancement and feed the world sustainability meter. Unsustainable builds drain upkeep.</p>
            {(world?.parcels ?? []).map((parcel) => (
              <article key={parcel.id} className="mentor-card">
                <p className="eyebrow">{parcel.assetKind} · {parcel.example ? "example" : "parcel"}</p>
                <h3>{parcel.name}</h3>
                <p className="fine">{parcel.assetLabel}</p>
                <p>{parcel.stewardName} · Enhancement {parcel.enhancement}</p>
                <p>Sustainability {parcel.sustainability} · energy {parcel.energy} · water {parcel.water} · materials {parcel.materials} · nature restored {parcel.nature}</p>
                <p className="fine">{parcel.heldShares} of {parcel.totalShares} shares held · you hold {parcel.myShares}</p>
                {parcel.builds.map((build) => (
                  <p key={build.id} className="fine">
                    {build.name} · Sustainability {build.sustainability} · {build.sustainable ? "sustainable" : "unsustainable"}{build.example ? " · example" : ""}
                  </p>
                ))}
                {parcel.proposal && (
                  <p className="fine">{parcel.stewardName} proposes {parcel.proposal.name} · Sustainability {parcel.proposal.sustainability}</p>
                )}
                <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "parcel-hold", parcelId: parcel.id, shares: 1 })}>
                  Hold 1 share · 10 illustrative points
                </button>
                {parcel.proposal && (
                  <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "parcel-accept-build", parcelId: parcel.id })}>
                    Accept sustainable build · 8 illustrative points
                  </button>
                )}
                <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "parcel-unsustainable-build", parcelId: parcel.id })}>
                  Place unsustainable build · 8 points and 4 upkeep
                </button>
              </article>
            ))}
          </div>
        )}

        {step === "News" && (
          <div className="stack">
            <p className="eyebrow">Enhanced Earth News · example edition</p>
            <h2>{world?.news?.headline ?? "The day's edition is still forming."}</h2>
            <p className="lede">{(world?.narration ?? []).join(" ")}</p>
            <h3>Top missions</h3>
            <ul className="milestones">{(world?.news?.missions ?? []).map((item) => <li key={item}>{item}</li>)}</ul>
            <h3>Rising regions</h3>
            <ul className="milestones">{(world?.news?.rising ?? []).map((item) => <li key={item}>{item}</li>)}</ul>
            <p>Spotlight: {world?.news?.spotlight ?? "ONE Mentor"}</p>
            <p className="fine">Optimization trend: {(world?.news?.trend ?? world?.optimization.history ?? []).join(" → ")}</p>
            {world?.founding?.publicSong && <p className="fine">{world.founding.publicSong}</p>}
            {world?.builders?.flags?.["spark-ledger"] && <p className="fine">{world.founding.sparkReport}</p>}
            {world?.founding?.featuredNews && <p className="fine">Featured News slot, opened with the owner's yes.</p>}
            <button type="button" className="primary" onClick={() => downloadNews(world?.news?.headline ?? "Enhanced Earth News")}>
              Download story card
            </button>
            <p className="fine">The card stays on this device. Nothing is posted.</p>
          </div>
        )}

        {step === "My Legend" && (
          <div className="stack">
            <p className="eyebrow">My Legend</p>
            <h2 className="legend-tagline">Enhanced Earth. We are the ancestors. {world?.legendName ?? "The Legend of ______."}</h2>
            <p className="lede">Today's players are the ancestors whose Legends future players will meet. The ONE Mentor helps you write the principles, mission, and voice, and keep a Decision Record over time.</p>
            {!world?.legendName && (
              <form
                className="stack"
                onSubmit={async (event) => {
                  event.preventDefault();
                  await act({ action: "name-legend", legendName: legendDraft }, "Character");
                }}
              >
                <label>
                  Your Legend
                  <input value={legendDraft} onChange={(event) => setLegendDraft(event.target.value)} maxLength={40} placeholder="The Legend of River" required />
                </label>
                <button type="submit" className="primary" disabled={busy}>Save The Legend of my name</button>
              </form>
            )}
            {(world?.storyArc ?? []).map((chapter) => (
              <article key={chapter.chapter} className="mentor-card">
                <p className="eyebrow">{chapter.chapter}</p>
                <h3>{chapter.title}</h3>
                <ol className="timeline">
                  {chapter.events.length === 0 ? <li>This chapter is still opening.</li> : chapter.events.map((event) => (
                    <li key={`${chapter.chapter}-${event.summary}`}>{event.summary}</li>
                  ))}
                </ol>
              </article>
            ))}
            <p className="fine">While you live, you may write your own Legacy Covenant. Only you can do this, and only with your explicit consent. It can be edited or revoked at any time. It activates only through the steward process in the charter.</p>
            <article className="mentor-card">
              <p className="eyebrow">Draft example · not active</p>
              <h3>{world?.sunheartExample.legendName ?? "The Legend of Sunheart"}</h3>
              <p className="fine">{world?.sunheartExample.label}</p>
              <ul className="milestones">{(world?.sunheartExample.principles ?? []).map((principle, index) => <li key={`${principle}-${index}`}>{principle}</li>)}</ul>
            </article>
            {world?.legendGuide && <p className="fine">A Legend is guiding you alongside the ONE Mentor.</p>}
            <form
              className="stack"
              onSubmit={async (event) => {
                event.preventDefault();
                await act({
                  action: "covenant-save",
                  authorName,
                  principles: covenantPrinciples.split("\n").map((item) => item.trim()).filter(Boolean),
                  mission,
                  voice,
                  boundaries,
                  stewards,
                  consent: covenantConsent,
                });
              }}
            >
              <label>Name to author as<input value={authorName} onChange={(event) => setAuthorName(event.target.value)} maxLength={40} required /></label>
              <label>Core principles, one per line<textarea value={covenantPrinciples} onChange={(event) => setCovenantPrinciples(event.target.value)} rows={4} required /></label>
              <label>Mission<input value={mission} onChange={(event) => setMission(event.target.value)} maxLength={180} required /></label>
              <label>Voice<input value={voice} onChange={(event) => setVoice(event.target.value)} maxLength={180} required /></label>
              <label>Boundaries<input value={boundaries} onChange={(event) => setBoundaries(event.target.value)} maxLength={180} required /></label>
              <label>Who may steward it<input value={stewards} onChange={(event) => setStewards(event.target.value)} maxLength={180} required /></label>
              <label className="toggle-row">
                <span><strong>I consent to this Legacy Covenant</strong><small>This is my own consent. No one else can create this Legend for me.</small></span>
                <input type="checkbox" checked={covenantConsent} onChange={(event) => setCovenantConsent(event.target.checked)} />
              </label>
              <button type="submit" className="primary" disabled={busy || !covenantConsent}>Save my covenant</button>
            </form>
            {world?.covenant && (
              <>
                <p className="fine">{world.covenant.label} Status: {world.covenant.status}.</p>
                <button type="button" className="choice" onClick={() => act({ action: "covenant-revoke" })}>Revoke my covenant</button>
                <h3>Decision Record</h3>
                <form
                  className="stack"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    await act({ action: "decision-record", situation: decisionSituation, decision: decisionTaken, reasoning: decisionReason });
                    setDecisionSituation("");
                    setDecisionTaken("");
                    setDecisionReason("");
                  }}
                >
                  <label>Situation<input value={decisionSituation} onChange={(event) => setDecisionSituation(event.target.value)} required /></label>
                  <label>Decision<input value={decisionTaken} onChange={(event) => setDecisionTaken(event.target.value)} required /></label>
                  <label>Reasoning<input value={decisionReason} onChange={(event) => setDecisionReason(event.target.value)} required /></label>
                  <button type="submit" className="choice" disabled={busy}>Add to the Decision Record</button>
                </form>
                <ul className="milestones">{world.covenant.decisions.map((item) => <li key={item.situation}>{item.situation} · {item.decision}</li>)}</ul>
              </>
            )}
            <h3>Ask the Legend</h3>
            <p className="fine">Stubbed. No real AI is called. Answers cite a recorded principle or decision, or say plainly when the Legend does not know.</p>
            <label>Situation<input value={situation} onChange={(event) => setSituation(event.target.value)} /></label>
            <button type="button" className="choice" disabled={busy || !situation} onClick={() => act({ action: "legend-ask", covenantId: world?.covenant?.id ?? "covenant-sunheart", situation })}>
              Ask the Legend
            </button>
            <ul className="milestones">{(world?.legendAsks ?? []).map((item) => <li key={item.id}>{item.answer}</li>)}</ul>
            <h3>Let the Legend decide</h3>
            <p className="fine">Only for those who invite it, within a scope they set. Decisions are logged, revertible, and can be overridden.</p>
            <label>Scope<input value={decideScope} onChange={(event) => setDecideScope(event.target.value)} /></label>
            <button type="button" className="choice" onClick={() => act({ action: "legend-scope", covenantId: world?.covenant?.id ?? "legend-hypatia", scope: decideScope, optedIn: true })}>
              Invite the Legend to decide in this scope
            </button>
            <label>Question<input value={decideQuestion} onChange={(event) => setDecideQuestion(event.target.value)} /></label>
            <button type="button" className="choice" disabled={!decideQuestion} onClick={() => act({ action: "legend-decide", covenantId: world?.covenant?.active ? world.covenant.id : "legend-hypatia", question: decideQuestion })}>
              Let the Legend decide
            </button>
            {(world?.legendDecisions ?? []).map((item) => (
              <article key={item.id} className="mentor-card">
                <p>{item.decision}</p>
                <p className="fine">{item.reverted ? "Reverted" : item.overridden ? "Overridden" : "Logged"}</p>
                {!item.reverted && <button type="button" className="text-button" onClick={() => act({ action: "legend-revert", decisionId: item.id })}>Revert</button>}
                {!item.overridden && <button type="button" className="text-button" onClick={() => act({ action: "legend-override", decisionId: item.id })}>Override</button>}
              </article>
            ))}
          </div>
        )}

        {step === "Sovereignty" && (
          <div className="stack">
            <p className="eyebrow">My Sovereignty</p>
            <h2>You own your story</h2>
            <p className="lede">Missions are invitations, never orders. You can opt out of autonomous actions at any time.</p>
            {([
              ["mentorGuide", "Mentor may guide"],
              ["operatorAct", "Operator may act"],
              ["droneObserve", "Drones may observe"],
              ["autonomous", "Allow autonomous actions"],
              ["missions", "Receive mission invitations"],
            ] as const).map(([key, label]) => (
              <label key={key} className="toggle-row">
                <span><strong>{label}</strong></span>
                <input
                  type="checkbox"
                  checked={world?.consent[key] ?? false}
                  onChange={(event) => act({
                    action: "consent",
                    ...world?.consent,
                    [key]: event.target.checked,
                  })}
                />
              </label>
            ))}
            <a className="primary" href="/api/export">Export everything</a>
            <button type="button" className="choice" onClick={() => act({ action: "leave" })}>Leave and take it with me</button>
            <button type="button" className="choice" onClick={() => act({ action: "delete" })}>Delete my data</button>
          </div>
        )}

        <div className="examples">
          <h3>Example avatars</h3>
          <p className="fine">Sample members. Names, places, and numbers are illustrative.</p>
          <ul>
            {EXAMPLE_AVATARS.slice(0, 8).map((avatar) => {
              const region = regionById(avatar.regionId);
              return (
                <li key={avatar.id}>
                  <button type="button" onClick={() => { setSelectedId(avatar.id); if (region) flyTo(region.lat, region.lng); }}>
                    <strong>{avatar.name}</strong>
                    <span>{region?.name}</span>
                    <em>{avatar.stage} · {avatar.points} pts</em>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {world?.founding?.breathGateOpen && !showFirstPath && (
        <div className="intro">
          <div className="intro-card">
            <p className="eyebrow">Breath Gate</p>
            <h2>Breath before screen</h2>
            <p>Take a few counted breaths. Enter the count yourself. The app does not guess it.</p>
            <label>Self-reported breath count<input id="breath-count" type="number" min={1} max={40} defaultValue={6} /></label>
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => {
                const input = document.getElementById("breath-count") as HTMLInputElement | null;
                void act({ action: "breath-count", count: Number(input?.value ?? 0) });
              }}
            >
              Save the count and enter
            </button>
            <button type="button" className="choice" disabled={busy} onClick={() => act({ action: "breath-gate", off: true })}>
              Switch the gate off
            </button>
            <p className="fine">Screen time earns nothing. The longer unbroken count lets your light reach farther.</p>
          </div>
        </div>
      )}

      {showFirstPath && (
        <FirstPath
          world={world}
          ready={ready}
          busy={busy}
          invited={Boolean(builderInvite)}
          hostCode={hostCode}
          hostName={(world?.hosts ?? []).find((host) => host.joinCode === hostCode)?.name ?? ""}
          act={act}
          onSkip={() => { void skipFirstPath(); }}
          onLit={(lat, lng) => {
            flyTo(lat, lng);
            setPanelOpen(false);
          }}
        />
      )}
      {builderInvite && !showFirstPath && (
        <p className="builder-invite-note">A builder invited you to One World.</p>
      )}

      {error && <p className="error" role="alert">{error}</p>}
    </main>
  );
}

function copyInvite(code: string) {
  const link = `${window.location.origin}/?invite=${encodeURIComponent(code)}`;
  void navigator.clipboard.writeText(link);
}

function downloadInvite(legendName: string, principle: string, code: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 1500;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#0b0914";
  ctx.fillRect(0, 0, 1200, 1500);
  ctx.fillStyle = "#d7c8ff";
  ctx.font = "32px sans-serif";
  ctx.fillText(legendName, 80, 160);
  ctx.fillStyle = "#f7f1e6";
  ctx.font = "54px Georgia";
  wrapText(ctx, principle, 80, 280, 1040, 64);
  ctx.font = "42px Georgia";
  ctx.fillText("You're invited to One World.", 80, 520);
  ctx.fillStyle = "#e8c27a";
  ctx.font = "28px sans-serif";
  ctx.fillText(`Referral ${code}`, 80, 620);
  ctx.fillStyle = "#c9bfb0";
  ctx.font = "24px sans-serif";
  ctx.fillText("Shared only if you choose to copy or download. Nothing is sent.", 80, 700);
  const link = document.createElement("a");
  link.download = "legend-invitation.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function downloadNews(headline: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 1500;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#07060c";
  ctx.fillRect(0, 0, 1200, 1500);
  const globe = document.querySelector(".globe-host canvas");
  if (globe instanceof HTMLCanvasElement) ctx.drawImage(globe, 80, 180, 1040, 780);
  ctx.fillStyle = "#e8c27a";
  ctx.font = "28px sans-serif";
  ctx.fillText("Enhanced Earth News · example", 80, 90);
  ctx.fillStyle = "#f7f1e6";
  ctx.font = "48px Georgia";
  wrapText(ctx, headline, 80, 1040, 1040, 58);
  const link = document.createElement("a");
  link.download = "enhanced-earth-news.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, line: number) {
  const words = text.split(" ");
  let current = "";
  let top = y;
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > width) {
      ctx.fillText(current, x, top);
      current = word;
      top += line;
    } else current = next;
  }
  if (current) ctx.fillText(current, x, top);
}

function Meter({ label, value, note }: { label: string; value: number; note: string }) {
  const width = Math.max(8, Math.min(100, Math.round(value * 50)));
  return (
    <div className="meter">
      <span>{label}</span>
      <i style={{ width: `${width}%` }} />
      <small>{note}</small>
    </div>
  );
}

function OperatorCard({
  operator,
  drones,
  actions,
  open,
  task,
  busy,
  onToggle,
  onTask,
  onMode,
  onFeedback,
  onSpawn,
  onRevert,
  onTakeover,
}: {
  operator: NonNullable<WorldSnapshot["memberOperator"]>;
  drones: WorldSnapshot["drones"];
  actions: WorldSnapshot["droneActions"];
  open: boolean;
  task: string;
  busy: boolean;
  onToggle: () => void;
  onTask: (value: string) => void;
  onMode: (mode: string) => void;
  onFeedback: (score: number) => void;
  onSpawn: (parentId: string) => void;
  onRevert: (actionId: number) => void;
  onTakeover: (nodeId: string) => void;
}) {
  return (
    <article className="mentor-card">
      <p className="eyebrow">Operator</p>
      <h3>{operator.name}</h3>
      <p className="fine">Mode {operator.mode} · Trust {operator.trust}. A human can always take over.</p>
      <p className="fine">
        Trust comes from honest contributions ({operator.honestContributions}), charter compliance ({operator.charterCompliance}), and feedback ({operator.feedback}).
      </p>
      <div className="choice-grid">
        {(["human", "assisted", "autonomous"] as const).map((mode) => (
          <button key={mode} type="button" className={operator.mode === mode ? "choice active" : "choice"} disabled={busy || !operator.allowedModes.includes(mode)} onClick={() => onMode(mode)}>
            {mode}
          </button>
        ))}
      </div>
      <label>
        Feedback
        <input type="range" min={0} max={100} defaultValue={operator.feedback} onMouseUp={(event) => onFeedback(Number(event.currentTarget.value))} onTouchEnd={(event) => onFeedback(Number(event.currentTarget.value))} />
      </label>
      <button type="button" className="text-button" onClick={onToggle}>{open ? "Hide operator tree" : "Show operator tree"}</button>
      {open && (
        <ul className="tree">
          {drones.map((drone) => (
            <li key={drone.id} style={{ marginLeft: drone.depth * 12 }}>
              <strong>{drone.name}</strong>
              <span>{drone.mode} · trust {drone.trust} · depth {drone.depth}</span>
              <em>{drone.reverted ? "Reverted" : drone.task}</em>
              <button type="button" className="text-button" disabled={busy} onClick={() => onSpawn(drone.id)}>Spawn drone</button>
              <button type="button" className="text-button" disabled={busy} onClick={() => onTakeover(drone.id)}>Human takeover</button>
            </li>
          ))}
        </ul>
      )}
      <label>
        Drone task
        <input value={task} onChange={(event) => onTask(event.target.value)} maxLength={80} />
      </label>
      <ul className="milestones">
        {actions.slice(0, 6).map((action) => (
          <li key={action.id}>
            {action.reverted ? "Reverted · " : ""}{action.summary}
            {!action.reverted && (
              <button type="button" className="text-button" onClick={() => onRevert(action.id)}>Revert</button>
            )}
          </li>
        ))}
      </ul>
    </article>
  );
}
