"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { setShoreAmbience } from "@/lib/ambient";
import { TIDE_ACTION, newTide, tideLine as tideText, tideStep, type TideEvent } from "@/lib/mechanics";
import { openVillage, person } from "@/one/window.js";
import { drawBuilders } from "@/one/builders.js";
import { mountTide } from "@/one/tideCarry.js";
import { PRIVATE_ASSET_ROUTE } from "@/lib/sceneAssets";
import { builderCards, labelAt } from "@/lib/builderCard";
import { conversation, startRounds } from "@/one/talk.js";
import { checkText, lastCheck } from "@/one/check.js";
import { clearNames, isTap, nameAt } from "@/one/names.js";
import { freshPress, stopWhen } from "@/one/stop.js";
import { sitLine } from "@/one/sit.js";
import { mountCheck } from "@/one/phoneCheckPanel.js";
import { ago, BUILDERS } from "@/one/builders.js";
import { seatEvents, unread, type VillageEvent } from "@/lib/villageTalk";

// The Koh Phangan village, drawn from the ONE scene file every version loads (public/one/village.scene.json).
// It takes the same props as HostShore, so either can be used. Nothing about the layout or look belongs in this file.
type Place = { id: string; name: string; says: string };
type Name = { id: string; name: string; x: number; y: number; w: number; h: number; d: number };
type Spot = Place & { d: number; sx: number; sy: number; seen: boolean };
type Seat = { id: string; byFire: boolean };
const maker = (living: boolean) => (three: unknown, look: object) => person(three, { ...look, living });
type Village = {
  move(x: number, y: number): void;
  turn(dx: number, dy: number): void;
  shot(name: string | null): void;
  goTo(id: string): void;
  going(): string | null;
  stop(): void;
  seatNear(): Seat | null;
  seat(): Seat | null;
  sit(): Seat | null;
  stand(): void;
  dress(look: { living: boolean }): void;
  jump(id: string): void;
  close(): void;
  stats(): { missing: string[]; version?: string; standIns?: string[]; fps?: number; shadows?: boolean; light?: boolean };
  at(): { x: number; z: number };
  village: { group: unknown; height(x: number, z: number): number; update(t: number): void; data: { info: Record<string, [string, string]>; places: { id: string; x: number; z: number }[] } };
};
type Box = { left: number; right: number; top: number; bottom: number };
type RecordRow = { name?: string; status?: string; piece?: string; time?: string; seat?: string | null };

const SIGN = "koh-phangan/welcome-gate/sign";
const FIRE = "koh-phangan/welcome-circle";

export function SharedShore({ soundOn, shot, tideLine = false, sitDown = false, livingPeople = false, phoneCheck = false, onClose, onUnavailable }: {
  joyMoments?: unknown; parcels?: unknown; builders?: unknown; structures?: unknown; builds?: unknown;
  soundOn: boolean; shot: "desktop" | "phone" | null; tideLine?: boolean; sitDown?: boolean; livingPeople?: boolean; phoneCheck?: boolean; onClose: () => void;
  /** Called when the scene or any of its 3D pieces is not there, so the caller can show the earlier shore. */
  onUnavailable?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const speaking = useRef<string | null>(null);
  const rounds = useRef<{ tick: () => void; begin: () => void; talking: () => boolean } | null>(null);
  const [line, setLine] = useState<{ name: string; when: string; text: string; url: string; source: string } | null>(null);
  const shown = useRef<Name[]>([]);
  const panels = useRef<Box[]>([]);
  const goingTo = useRef<string | null>(null);
  const [going, setGoing] = useState<string | null>(null);
  const [tapped, setTapped] = useState(false);
  const [bench, setBench] = useState(false);
  const [seat, setSeat] = useState<Seat | null>(null);
  const sit = () => { const to = village.current?.sit(); if (to) { goingTo.current = to.id; setGoing("a seat"); } };
  const checking = useRef<{ halt(by: string): void; running(): boolean; close(): void } | null>(null);
  const openedIn = useRef(0);
  const stopWalking = () => { checking.current?.halt("button"); village.current?.stop(); goingTo.current = null; setGoing(null); };
  const village = useRef<Village | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [near, setNear] = useState<Place | null>(null);
  const [tide, setTide] = useState(newTide);
  const [builderLines, setBuilderLines] = useState<string[]>([]);
  const [cards, setCards] = useState(() => builderCards([]));
  const cardsNow = useRef(cards);
  const [work, setWork] = useState<VillageEvent[]>([]);
  const unavailable = useRef(onUnavailable);
  unavailable.current = onUnavailable;
  const tideNow = useRef({ on: tideLine, state: tide, at: null as { x: number; z: number } | null });
  tideNow.current.on = tideLine;
  tideNow.current.state = tide;
  const tideDo = useRef((event: TideEvent) => {
    const next = tideStep(tideNow.current.state, event);
    if (next === tideNow.current.state) return;
    tideNow.current.state = next;
    setTide(next);
  });

  // The world's switches can arrive after the village has opened, so people change where they stand.
  const livingNow = useRef(livingPeople);
  const dressAll = useRef<(() => void) | null>(null);
  useEffect(() => { if (livingNow.current === livingPeople) return; livingNow.current = livingPeople; dressAll.current?.(); }, [livingPeople]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const openedAt = performance.now();
    let gone = false;
    let stopTide = () => {};
    const held = new Set<string>();
    const way: Record<string, [number, number]> = { w: [0, 1], arrowup: [0, 1], s: [0, -1], arrowdown: [0, -1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
    const push = () => {
      let x = 0;
      let y = 0;
      held.forEach((key) => { x += way[key][0]; y += way[key][1]; });
      village.current?.move(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
    };
    const down = (event: KeyboardEvent) => { const key = event.key.toLowerCase(); if (way[key]) { event.preventDefault(); if (freshPress(event, held.has(key))) { held.add(key); push(); } } };
    const up = (event: KeyboardEvent) => { held.delete(event.key.toLowerCase()); push(); };
    const still = () => { checking.current?.halt("left"); held.clear(); village.current?.stop(); goingTo.current = null; setGoing(null); };
    let from: [number, number] | null = null;
    let began: { x: number; y: number; t: number } | null = null;
    const spot = (event: PointerEvent) => ({ x: event.clientX, y: event.clientY, t: event.timeStamp });
    const press = (event: PointerEvent) => { from = [event.clientX, event.clientY]; began = event.isPrimary ? spot(event) : null; el.setPointerCapture(event.pointerId); };
    const drag = (event: PointerEvent) => { if (!from) return; village.current?.turn(event.clientX - from[0], event.clientY - from[1]); from = [event.clientX, event.clientY]; };
    const lift = () => { from = null; began = null; };
    // A tap on a name walks you there. A drag still looks around.
    const tap = (event: PointerEvent) => {
      const edge = el.getBoundingClientRect();
      const name = isTap(began, spot(event)) ? nameAt(shown.current, event.clientX - edge.left, event.clientY - edge.top) as Name | null : null;
      lift();
      if (!name || shot) return;
      village.current?.goTo(name.id);
      goingTo.current = name.id;
      setGoing(name.name);
      setTapped(true);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    const stopListening = stopWhen(window, document, still);
    el.addEventListener("pointerdown", press);
    el.addEventListener("pointermove", drag);
    el.addEventListener("pointerup", tap);
    el.addEventListener("pointercancel", lift);
    const loadRecord = async () => {
      try {
        const response = await fetch("/api/shared-record", { cache: "no-store" });
        if (!response.ok) return [] as RecordRow[];
        const data = await response.json() as { rows?: RecordRow[] };
        return Array.isArray(data.rows) ? data.rows : [];
      } catch {
        return [] as RecordRow[];
      }
    };
    const debug = process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).get("debug") === "1";
    const dressed = livingNow.current;
    openVillage({
      THREE, GLTFLoader, host: el, base: "/one/", look: { living: livingNow.current },
      privateAssets: PRIVATE_ASSET_ROUTE,
      debug,
      onNear: (place: Place | null) => {
        if (gone) return;
        setNear(place);
        if (place?.id === FIRE && !rounds.current?.talking()) rounds.current?.begin(); // walk to the fire and they come and talk
      },
      onLabels: (list: Spot[], rect: (id: string) => Box | null) => {
        const box = labels.current;
        if (!box) return;
        const sign = rect(SIGN); // names never cover the carved sign
        const wide = el.clientWidth;
        const tall = el.clientHeight;
        // The bubble sits over whoever is speaking and stays inside the screen. Out of sight or far away, it waits.
        const said = bubble.current;
        const from = said && speaking.current ? list.find((spot) => spot.id === speaking.current) : undefined;
        let hide: [number, number, number, number] | null = null;
        if (said) {
          const seen = Boolean(from?.seen && from.d < 34);
          said.style.visibility = seen ? "visible" : "hidden";
          if (from && seen) {
            const w = said.offsetWidth, h = said.offsetHeight;
            const left = Math.max(12, Math.min(wide - w - 12, from.sx * wide - w / 2));
            const top = Math.max(wide <= 700 ? 100 : 12, Math.min(tall - h - 150, from.sy * tall - h - 12));
            said.style.transform = `translate(${left}px, ${top}px)`;
            hide = [left, top, left + w, top + h];
          }
        }
        const nodes = list.map((_, index) => (box.children[index] ?? box.appendChild(Object.assign(document.createElement("div"), { className: "shore-label" }))) as HTMLDivElement);
        const before = new Set(shown.current.map((name) => name.id));
        const free: Name[] = [];
        const keepOff: Box[] = [{ left: -999, right: 2, top: -999, bottom: 9999 }, { left: wide - 2, right: wide + 999, top: -999, bottom: 9999 }, { left: -999, right: wide + 999, top: -999, bottom: 2 }]; // the edges of the screen
        if (sign) keepOff.push({ left: sign.left * wide, right: sign.right * wide, top: sign.top * tall, bottom: sign.bottom * tall });
        keepOff.push(...panels.current); // no name slides under the words at the top or the card
        if (hide) keepOff.push({ left: hide[0], top: hide[1], right: hide[2], bottom: hide[3] });
        list.forEach((spot, index) => {
          const node = nodes[index];
          const text = cardsNow.current.has(spot.id) ? labelAt(cardsNow.current.get(spot.id)!, spot.d) : spot.name;
          if (node.textContent !== text) { node.textContent = text; node.dataset.w = String(node.offsetWidth); node.dataset.h = String(node.offsetHeight); }
          const w = Number(node.dataset.w), h = Number(node.dataset.h);
          const x = Math.max(w / 2 + 6, Math.min(wide - w / 2 - 6, spot.sx * wide)), y = spot.sy * tall;
          if (spot.seen && !(hide && spot.id === speaking.current) && spot.id !== "koh-phangan/welcome-gate" && spot.d > 7 && spot.d < 48) free.push({ id: spot.id, name: spot.name, x, y, w, h, d: spot.d });
        });
        shown.current = clearNames(free, before, keepOff) as Name[]; // names never cover each other
        list.forEach((spot, index) => {
          const name = shown.current.find((one) => one.id === spot.id);
          nodes[index].style.opacity = name ? String(Math.min(1, (50 - spot.d) / 12)) : "0";
          nodes[index].toggleAttribute("data-going", goingTo.current === spot.id);
          if (name) nodes[index].style.transform = `translate(${name.x}px, ${name.y}px) translate(-50%, -100%)`;
        });
      },
    }).then(async (opened: Village) => {
      if (gone) { opened.close(); return; }
      if (opened.stats().missing.length && unavailable.current) { opened.close(); unavailable.current(); return; }
      village.current = opened;
      stopTide = mountTide(THREE, opened.village, tideNow, tideDo, shot);
      const rows = await loadRecord();
      if (gone) return;
      const figures = drawBuilders({ THREE, village: opened.village, at: () => opened.at(), person: maker(livingNow.current) });
      dressAll.current = () => { opened.dress({ living: livingNow.current }); figures.dress(maker(livingNow.current)); };
      if (dressed !== livingNow.current) dressAll.current(); // the switch arrived while the village was opening
      let seats: VillageEvent[] = [], work: VillageEvent[] = [];
      const loadWork = async () => {
        try {
          const response = await fetch("/api/builders-live", { cache: "no-store" });
          work = response.ok ? ((await response.json()) as { village?: VillageEvent[] }).village ?? [] : unread(work);
        } catch {
          work = unread(work); // Out of reach: what we knew before no longer says passed or waiting.
        }
        if (!gone) setWork(work);
      };
      const fire = opened.village.data.places.find((place) => place.id === FIRE);
      if (!shot && fire) {
        void loadWork();
        rounds.current = startRounds({
          figures, fire,
          lines: () => conversation([...work, ...seats], Date.now()),
          onLine: (next: { by: string; at: number; text: string; url: string; source: string } | null) => {
            const who = next && BUILDERS.find((builder) => builder.id === next.by);
            speaking.current = who ? who.place : null;
            setLine(who && next ? { name: who.name, when: ago(next.at, Date.now()), text: next.text, url: next.url, source: next.source } : null);
          },
        });
      }
      const showRows = (next: RecordRow[]) => {
        seats = seatEvents(next);
        const lines = next.flatMap((row) => {
          const name = String(row.name || "").trim();
          if (!name) return [];
          const status = row.status === "building" || row.status === "paused" ? row.status : "away";
          // Only an owner-approved seat is one of the three AI builders. A lookalike name reads as a member.
          return [`${name} · ${row.seat ? "AI" : "member"} · ${status}${row.piece ? ` · ${row.piece}` : ""}`];
        });
        setBuilderLines(lines);
        const fresh = builderCards(next);
        fresh.forEach((card) => figures.set(card.id, card.state));
        cardsNow.current = fresh;
        setCards(fresh);
      };
      showRows(rows);
      const measure = () => {
        const edge = el.getBoundingClientRect();
        panels.current = [...(el.parentElement?.querySelectorAll(".shore-hud, .shore-builder, .shore-pad") ?? [])].map((panel) => panel.getBoundingClientRect()).filter((box) => box.width > 0)
          .map((box) => ({ left: box.left - edge.left, right: box.right - edge.left, top: box.top - edge.top, bottom: box.bottom - edge.top }));
      };
      const tick = window.setInterval(() => { measure(); tideNow.current.at = opened.at(); rounds.current?.tick(); if (goingTo.current && !opened.going()) { goingTo.current = null; setGoing(null); } setSeat(opened.seat()); setBench(Boolean(opened.seatNear())); }, 200);
      const reread = window.setInterval(() => { if (!shot) void loadWork(); }, 300000);
      const refresh = window.setInterval(() => {
        void loadRecord().then((next) => { if (!gone) showRows(next); });
      }, 30000);
      if (debug) {
        (window as unknown as { __shore?: unknown }).__shore = {
          stats: () => opened.stats(),
          at: () => opened.at(),
          seat: () => opened.seat(),
          goTo: (id: string) => opened.goTo(id),
          jump: (id: string) => opened.jump(id),
          move: (x: number, y: number) => opened.move(x, y),
        };
      }
      if (shot) opened.shot(shot === "phone" ? "arrival_phone" : "arrival");
      openedIn.current = performance.now() - openedAt;
      setState("ready");
      const close = opened.close.bind(opened);
      opened.close = () => { window.clearInterval(tick); window.clearInterval(refresh); window.clearInterval(reread); rounds.current = null; dressAll.current = null; stopTide(); close(); };
    }).catch(() => { if (gone) return; if (unavailable.current) unavailable.current(); else setState("failed"); });
    return () => {
      gone = true;
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      stopListening();
      village.current?.close();
      village.current = null;
    };
  }, [shot]);

  // The phone check walks you round and times the picture on this device. It sends nothing.
  useEffect(() => {
    const open = village.current;
    const shore = host.current?.parentElement;
    if (!phoneCheck || shot || state !== "ready" || !open || !shore) return;
    const places = open.village.data.places.map((place) => ({ ...place, name: open.village.data.info[place.id]?.[0] }));
    const check = mountCheck({
      host: shore, places, where: "in the web version", loadMs: openedIn.current,
      goTo: (id: string) => { open.goTo(id); goingTo.current = id; setGoing(open.village.data.info[id]?.[0] ?? "the next place"); },
      going: () => open.going(), stop: () => { open.stop(); goingTo.current = null; setGoing(null); }, at: () => open.at(), stats: () => open.stats(), pad: ".shore-pad button",
    });
    checking.current = check;
    return () => { check.close(); checking.current = null; };
  }, [phoneCheck, shot, state]);

  useEffect(() => {
    setShoreAmbience(soundOn);
    return () => setShoreAmbience(false);
  }, [soundOn]);

  const card = near ? cards.get(near.id) : undefined;
  const check = card ? lastCheck(card.id, work, Date.now()) : null;
  const hold = (x: number, y: number) => ({
    onPointerDown: () => village.current?.move(x, y),
    onPointerUp: () => village.current?.move(0, 0),
    onPointerLeave: () => village.current?.move(0, 0),
    onPointerCancel: () => village.current?.move(0, 0),
  });

  return (
    <section className="shore" aria-label="Koh Phangan shore" data-shore-ready={state === "ready" ? "1" : "0"} data-shared-scene="1">
      <div ref={host} className="shore-canvas" style={{ touchAction: "none" }} />
      <div ref={labels} className="shore-labels" aria-hidden="true" />
      {!shot && line && (
        <div ref={bubble} className="shore-say" style={{ visibility: "hidden" }}>
          <p className="shore-say-who">Recap · {line.name} · AI · written {line.when}</p>
          <p>{line.text}</p>
          <p className="shore-say-from">Not live. As signed in {line.url ? <a href={line.url} target="_blank" rel="noreferrer">{line.source}</a> : `the ${line.source}`}.</p>
        </div>
      )}
      {!shot && (
        <div className="shore-hud">
          <p className="eyebrow">{near ? near.name : "Koh Phangan shore"}</p>
          <p role="status">{state === "failed" ? "The village could not open here. The globe still works." : state === "loading" ? "Flying down to the bay." : tideLine ? tideText(tide) : going ? `Walking to: ${going}.` : seat ? sitLine(seat) : near ? near.says : "Follow the stone path."}</p>
          {going && <p><button type="button" className="choice shore-stop" onClick={stopWalking}>Stop walking</button></p>}
          {sitDown && !going && (seat || bench) && <p><button type="button" className="choice shore-sit" onClick={seat ? () => village.current?.stand() : sit}>{seat ? "Stand up" : "Sit down"}</button></p>}
          {state === "ready" && !tapped && !seat && !tideLine && <p className="shore-hint">Tap a name to walk there.</p>}
          {tideLine && tide.stage === "asking" && (
            <p>
              <button type="button" className="choice" onClick={() => tideDo.current({ type: "carry" })}>Carry it to the bin</button>
              <button type="button" className="choice" onClick={() => tideDo.current({ type: "leave" })}>Leave it for someone else</button>
            </p>
          )}
          {tideLine && tide.stage === "left" && (
            <button type="button" className="choice" onClick={() => tideDo.current({ type: "again" })}>Turn the tide back</button>
          )}
          {tideLine && tide.stage === "clean" && <p>For real: {TIDE_ACTION}</p>}
          {!card && builderLines.length > 0 && (
            <ul className="fine">
              {builderLines.map((line) => <li key={line}>{line}</li>)}
            </ul>
          )}
          <button type="button" className="choice shore-back" onClick={onClose}><span className="shore-back-full">Back to the globe</span><span className="shore-back-short">Globe</span></button>
        </div>
      )}
      {!shot && card && (
        <div className="shore-builder" role="status">
          <p><strong>{card.name}</strong> <span className="shore-builder-tag">AI builder</span></p>
          <p>{card.now}</p>
          {card.when && <p className="shore-builder-when">{card.when}</p>}
          {check && (
            <p className="shore-builder-check" data-check={check.state}>
              <strong>{check.word}</strong> {checkText(check, (id: string) => BUILDERS.find((builder) => builder.id === id)?.name ?? id, Date.now())}
              {check.url && <> <a href={check.url} target="_blank" rel="noreferrer">Read it in {check.source}</a></>}
            </p>
          )}
        </div>
      )}
      {!shot && (
        <div className="shore-pad" aria-label="Walk">
          <button type="button" {...hold(0, 1)}>Ahead</button>
          <button type="button" {...hold(-1, 0)}>Left</button>
          <button type="button" {...hold(1, 0)}>Right</button>
          <button type="button" {...hold(0, -1)}>Back</button>
        </div>
      )}
    </section>
  );
}
