/** The World Tree, by Claude. It grows only from receipt events. Off until its feature flag is on. No drawing code here, so any window can use it. */
export const mechanic = {
  id: "world-tree",
  flag: "world-tree",
  title: "The World Tree",
  summary: "When this flag is on, a tree stands on the Koh Phangan shore. Finished work is a bud. A leaf opens only when a different, independent reviewer has passed it.",
  defaultEnabled: false,
} as const;

/** Names follow world-data contract v0. seq settles the order, because several events can share one time. */
export type TreeEvent = {
  seq: number;
  receipt_id: string;
  kind: "claimed" | "submitted" | "reviewed" | "withdrawn" | "revoked";
  by: string;
  by_type: "ai" | "human";
  title?: string;
  consent?: boolean;
  evidence?: string;
  verdict?: "pass" | "fix";
};
export type TreeStage = "bud" | "opening" | "leaf";
export type TreeItem = { receipt_id: string; title: string; maker: string; stage: TreeStage; note: string; slot: number };
export type Point = readonly [number, number, number];
export type Limb = { from: Point; to: Point; r0: number; r1: number; sides: number };

export const TREE_PLACE = { place_id: "koh-phangan/world-tree", x: 5.2, z: -2.4 } as const;
export const TREE_SLOTS = 24;

export function worldTreeOn(flags: Record<string, boolean>): boolean {
  return flags[mechanic.flag] === true;
}

const named = (event: TreeEvent) => `${event.by} · ${event.by_type === "ai" ? "AI" : "person"}`;

/**
 * Turns events into what hangs on the tree.
 * independent holds receipt IDs whose reviewer the server itself confirmed as independent. An event can never claim that.
 */
export function treeItems(events: readonly TreeEvent[], independent: ReadonlySet<string> = new Set()): TreeItem[] {
  type Row = { claim: TreeEvent; order: number; evidence: string; stage: TreeStage | null; note: string; closed: boolean };
  const rows = new Map<string, Row>();
  let order = 0;
  for (const event of [...events].sort((a, b) => a.seq - b.seq)) {
    const row = rows.get(event.receipt_id);
    if (event.kind === "claimed") {
      if (!row && event.consent === true) rows.set(event.receipt_id, { claim: event, order: -1, evidence: "", stage: null, note: "", closed: false });
      continue;
    }
    if (!row || row.closed) continue;
    const maker = event.by === row.claim.by;
    if (event.kind === "submitted") {
      if (!maker || !event.evidence || row.stage === "opening" || row.stage === "leaf") continue;
      if (row.order < 0) row.order = order++;
      Object.assign(row, { evidence: event.evidence, stage: "bud", note: "Finished, and waiting for someone else to check it." });
    } else if (event.kind === "reviewed") {
      if (maker || row.stage !== "bud" || event.evidence !== row.evidence) continue;
      if (event.verdict === "fix") row.note = `${named(event)} asked for a fix.`;
      else if (event.verdict === "pass") {
        const sure = independent.has(event.receipt_id);
        row.stage = sure ? "leaf" : "opening";
        row.note = sure ? `Passed by ${named(event)}.` : `Passed by ${named(event)}. It opens fully once an independent reviewer confirms it.`;
      }
    } else if (maker) row.closed = true;
  }
  return [...rows.values()]
    .filter((row) => !row.closed && row.stage && row.order >= order - TREE_SLOTS)
    .sort((a, b) => b.order - a.order)
    .map((row) => ({
      receipt_id: row.claim.receipt_id,
      title: row.claim.title ?? "A contribution",
      maker: named(row.claim),
      stage: row.stage as TreeStage,
      note: row.note,
      slot: row.order % TREE_SLOTS,
    }));
}

export function treeCount(items: readonly TreeItem[]): string {
  const count = (stage: TreeStage) => items.filter((item) => item.stage === stage).length;
  const say = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return `${say(count("leaf"), "leaf", "leaves")} · ${count("opening")} opening · ${say(count("bud"), "bud", "buds")}`;
}

/** The tree's bones, in web units (y up). Tips are the slots, and slot 0 is the first work ever submitted. */
export function treeShape(): { limbs: Limb[]; tips: Point[] } {
  const limbs: Limb[] = [];
  const trunk: Point[] = [[0, -0.05, 0], [0.14, 1.0, 0.06], [-0.06, 1.95, -0.05], [0.05, 2.75, 0.02]];
  const width = [0.36, 0.23, 0.17, 0.1];
  for (let i = 0; i < 3; i += 1) limbs.push({ from: trunk[i], to: trunk[i + 1], r0: width[i], r1: width[i + 1], sides: 7 });
  for (let i = 0; i < 5; i += 1) {
    const a = i * 1.257 + 0.4;
    limbs.push({ from: [Math.cos(a) * 0.12, 0.34, Math.sin(a) * 0.12], to: [Math.cos(a) * 0.82, -0.06, Math.sin(a) * 0.82], r0: 0.15, r1: 0.04, sides: 4 });
  }
  const ends: Point[] = [];
  const forks: Point[] = [];
  const more: Point[] = [];
  for (let i = 0; i < 8; i += 1) {
    const a = i * 2.4 + 0.9;
    const t = i / 7;
    const h = 1.35 + t * 1.3;
    const reach = 1.75 - t * 0.85;
    const at = (r: number, y: number, turn = 0): Point => [Math.cos(a + turn) * r, y, Math.sin(a + turn) * r];
    const root: Point = [0.03, h, 0];
    const elbow = at(reach * 0.55, h + 0.28);
    // Limbs overlap a little at the elbow, so no gap shows.
    const elbowIn = at(reach * 0.51, h + 0.255);
    const end = at(reach, h + 0.95);
    limbs.push({ from: root, to: elbow, r0: 0.105, r1: 0.07, sides: 5 }, { from: elbowIn, to: end, r0: 0.075, r1: 0.025, sides: 5 });
    const left = at(reach * 0.95, h + 0.55, 0.5);
    const right = at(reach * 0.8, h + 0.85, -0.55);
    limbs.push({ from: elbow, to: left, r0: 0.055, r1: 0.022, sides: 4 }, { from: elbow, to: right, r0: 0.055, r1: 0.018, sides: 4 });
    ends.push(end);
    forks.push(left);
    more.push(right);
  }
  return { limbs, tips: [...ends, ...forks, ...more] };
}
