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

// The Koh Phangan village, drawn from the ONE scene file every version loads (public/one/village.scene.json).
// It takes the same props as HostShore, so either can be used. Nothing about the layout or look belongs in this file.
type Place = { id: string; name: string; says: string };
type Spot = Place & { d: number; sx: number; sy: number; seen: boolean };
type Village = {
  move(x: number, y: number): void;
  turn(dx: number, dy: number): void;
  shot(name: string | null): void;
  goTo(id: string): void;
  jump(id: string): void;
  close(): void;
  stats(): { missing: string[]; fps?: number; shadows?: boolean; light?: boolean };
  at(): { x: number; z: number };
  village: { group: unknown; height(x: number, z: number): number; update(t: number): void };
};
type Box = { left: number; right: number; top: number; bottom: number };
type RecordRow = { name?: string; status?: string; piece?: string; time?: string; seat?: string | null };

const SIGN = "koh-phangan/welcome-gate/sign";

export function SharedShore({ soundOn, shot, tideLine = false, onClose, onUnavailable }: {
  joyMoments?: unknown; parcels?: unknown; builders?: unknown; structures?: unknown; builds?: unknown;
  soundOn: boolean; shot: "desktop" | "phone" | null; tideLine?: boolean; onClose: () => void;
  /** Called when the scene or any of its 3D pieces is not there, so the caller can show the earlier shore. */
  onUnavailable?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const village = useRef<Village | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [near, setNear] = useState<Place | null>(null);
  const [tide, setTide] = useState(newTide);
  const [builderLines, setBuilderLines] = useState<string[]>([]);
  const [cards, setCards] = useState(() => builderCards([]));
  const cardsNow = useRef(cards);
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

  useEffect(() => {
    const el = host.current;
    if (!el) return;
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
    const down = (event: KeyboardEvent) => { const key = event.key.toLowerCase(); if (way[key]) { held.add(key); event.preventDefault(); push(); } };
    const up = (event: KeyboardEvent) => { held.delete(event.key.toLowerCase()); push(); };
    const still = () => { held.clear(); push(); };
    let from: [number, number] | null = null;
    const press = (event: PointerEvent) => { from = [event.clientX, event.clientY]; el.setPointerCapture(event.pointerId); };
    const drag = (event: PointerEvent) => { if (!from) return; village.current?.turn(event.clientX - from[0], event.clientY - from[1]); from = [event.clientX, event.clientY]; };
    const lift = () => { from = null; };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", still);
    el.addEventListener("pointerdown", press);
    el.addEventListener("pointermove", drag);
    el.addEventListener("pointerup", lift);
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
    openVillage({
      THREE, GLTFLoader, host: el, base: "/one/",
      privateAssets: PRIVATE_ASSET_ROUTE,
      debug,
      onNear: (place: Place | null) => { if (!gone) setNear(place); },
      onLabels: (list: Spot[], rect: (id: string) => Box | null) => {
        const box = labels.current;
        if (!box) return;
        const sign = rect(SIGN); // names never cover the carved sign
        const wide = el.clientWidth;
        const tall = el.clientHeight;
        list.forEach((spot, index) => {
          const node = (box.children[index] ?? box.appendChild(Object.assign(document.createElement("div"), { className: "shore-label" }))) as HTMLDivElement;
          const text = cardsNow.current.has(spot.id) ? labelAt(cardsNow.current.get(spot.id)!, spot.d) : spot.name;
          if (node.textContent !== text) { node.textContent = text; node.dataset.half = String(node.offsetWidth / 2 / wide); }
          const half = Number(node.dataset.half);
          const over = Boolean(sign && spot.sx + half > sign.left && spot.sx - half < sign.right && spot.sy > sign.top && spot.sy - 26 / tall < sign.bottom);
          const show = spot.seen && !over && spot.id !== "koh-phangan/welcome-gate" && spot.d > 7 && spot.d < 48;
          node.style.opacity = show ? String(Math.min(1, (50 - spot.d) / 12)) : "0";
          node.style.transform = `translate(${spot.sx * wide}px, ${spot.sy * tall}px) translate(-50%, -100%)`;
        });
      },
    }).then(async (opened: Village) => {
      if (gone) { opened.close(); return; }
      if (opened.stats().missing.length && unavailable.current) { opened.close(); unavailable.current(); return; }
      village.current = opened;
      stopTide = mountTide(THREE, opened.village, tideNow, tideDo, shot);
      const rows = await loadRecord();
      if (gone) return;
      const figures = drawBuilders({ THREE, village: opened.village, person });
      const showRows = (next: RecordRow[]) => {
        const lines = next.flatMap((row) => {
          const name = String(row.name || "").trim();
          if (!name) return [];
          const status = row.status === "building" || row.status === "paused" ? row.status : "away";
          return [`${name} · ${status}${row.piece ? ` · ${row.piece}` : ""}`];
        });
        setBuilderLines(lines);
        const fresh = builderCards(next);
        fresh.forEach((card) => figures.set(card.id, card.state));
        cardsNow.current = fresh;
        setCards(fresh);
      };
      showRows(rows);
      const tick = window.setInterval(() => { tideNow.current.at = opened.at(); }, 200);
      const refresh = window.setInterval(() => {
        void loadRecord().then((next) => { if (!gone) showRows(next); });
      }, 30000);
      if (debug) {
        (window as unknown as { __shore?: unknown }).__shore = {
          stats: () => opened.stats(),
          at: () => opened.at(),
          goTo: (id: string) => opened.goTo(id),
          jump: (id: string) => opened.jump(id),
          move: (x: number, y: number) => opened.move(x, y),
        };
      }
      if (shot) opened.shot(shot === "phone" ? "arrival_phone" : "arrival");
      setState("ready");
      const close = opened.close.bind(opened);
      opened.close = () => { window.clearInterval(tick); window.clearInterval(refresh); stopTide(); close(); };
    }).catch(() => { if (gone) return; if (unavailable.current) unavailable.current(); else setState("failed"); });
    return () => {
      gone = true;
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", still);
      village.current?.close();
      village.current = null;
    };
  }, [shot]);

  useEffect(() => {
    setShoreAmbience(soundOn);
    return () => setShoreAmbience(false);
  }, [soundOn]);

  const card = near ? cards.get(near.id) : undefined;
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
      {!shot && (
        <div className="shore-hud">
          <p className="eyebrow">{near ? near.name : "Koh Phangan shore"}</p>
          <p role="status">{state === "failed" ? "The village could not open here. The globe still works." : state === "loading" ? "Flying down to the bay." : tideLine ? tideText(tide) : near ? near.says : "Follow the stone path."}</p>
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
          <button type="button" className="choice shore-back" onClick={onClose}><span className="shore-back-full">Back to the globe</span><span className="shore-back-short">Back</span></button>
        </div>
      )}
      {!shot && card && (
        <div className="shore-builder" role="status">
          <p><strong>{card.name}</strong> <span className="shore-builder-tag">AI builder</span></p>
          <p>{card.now}</p>
          {card.when && <p className="shore-builder-when">{card.when}</p>}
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
