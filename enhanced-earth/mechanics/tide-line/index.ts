/** The Tide Line, by Claude. A small beach quest. Off until its feature flag is on. */
export const mechanic = {
  id: "tide-line",
  flag: "tide-line",
  title: "The Tide Line",
  summary: "When this flag is on, three pieces of rubbish lie on the Koh Phangan shore. Carry them to the bin, or leave them. Broken glass is flagged, never picked up by hand.",
  defaultEnabled: false,
} as const;

export type TideItem = { id: "bottle" | "bag" | "glass"; x: number; z: number; state: "there" | "held" | "binned" | "flagged" | "gone" };
export type TideState = { stage: "asking" | "carrying" | "left" | "clean"; items: TideItem[] };
export type TideEvent = { type: "carry" } | { type: "leave" } | { type: "again" } | { type: "move"; x: number; z: number };

export const TIDE_BIN = { x: 2.6, z: 1.6 } as const;
export const TIDE_REACH = 1.1;
export const TIDE_ACTION = "Next time you are on a beach, take a photo before and after, with no people in it. Leave anything sharp. Someone else confirms it.";

export function tideLineOn(flags: Record<string, boolean>): boolean {
  return flags[mechanic.flag] === true;
}

export function newTide(): TideState {
  return {
    stage: "asking",
    items: [
      { id: "bottle", x: 1.4, z: -2.6, state: "there" },
      { id: "bag", x: -2.2, z: -3.4, state: "there" },
      { id: "glass", x: -5.4, z: -2.8, state: "there" },
    ],
  };
}

const near = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z) < TIDE_REACH;

export function tideStep(state: TideState, event: TideEvent): TideState {
  if (event.type === "carry") return state.stage === "asking" ? { ...state, stage: "carrying" } : state;
  if (event.type === "leave") {
    return state.stage === "asking" ? { stage: "left", items: state.items.map((item) => ({ ...item, state: "gone" })) } : state;
  }
  if (event.type === "again") return state.stage === "left" ? newTide() : state;
  if (state.stage !== "carrying") return state;
  let changed = false;
  let items = state.items.map((item) => {
    if (item.state !== "there" || !near(item, event)) return item;
    changed = true;
    return { ...item, state: item.id === "glass" ? "flagged" : "held" } as TideItem;
  });
  const done = items.every((item) => item.state !== "there") && near(TIDE_BIN, event);
  if (done) items = items.map((item) => (item.state === "held" ? { ...item, state: "binned" } : item));
  if (!changed && !done) return state;
  return { stage: done ? "clean" : "carrying", items };
}

export function tideLine(state: TideState): string {
  if (state.stage === "asking") return "Rubbish at the water's edge. Your hands are free, and there's a bin by the gate.";
  if (state.stage === "left") return "The next tide takes it out to sea. No blame. It's still your choice.";
  if (state.stage === "clean") return "The next person to walk here sees a clean beach.";
  const left = state.items.filter((item) => item.state === "there").length;
  if (!left) return "Now walk to the bin.";
  const glass = state.items.some((item) => item.state === "flagged") ? " The glass is flagged for someone with gloves." : "";
  return `Walk to each piece. ${left} to go.${glass}`;
}
