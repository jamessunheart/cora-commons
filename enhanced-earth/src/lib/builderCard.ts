/** What a visitor reads when they walk up to a builder in the village. Plain rules with no drawing, so Unreal can follow them too.
 *  It repeats only what the public Shared Record says. With no row, it says so. */
import { BUILDERS, ago } from "../one/builders.js";

export type PublicRow = { name?: string; status?: string; piece?: string; time?: string; seat?: string | null };
export type FigureState = "building" | "paused" | "quiet";
export type BuilderCard = { id: string; name: string; state: FigureState; label: string; now: string; when: string };

/** From further away than this, in metres, a name stays short so names don't crowd each other. */
export const LABEL_NEAR = 14;

/** The name over a figure: short from afar, with what they are doing once you are near. */
export function labelAt(card: BuilderCard, metres: number): string {
  return metres > LABEL_NEAR ? `${card.name} · AI` : card.label;
}

const FIGURES: Record<string, string> = { claude: "claude", grok: "grok", astra: "astra", chatgpt: "astra" };

/** Which of the three figures a name belongs to, or null. "ChatGPT (Astra)" and "The Legend of Grok, the Wayfinder" count. "Claudette" does not. */
export function figureOf(name: string | null | undefined): string | null {
  const plain = (name ?? "").normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/\s+/g, " ").trim().replace(/^the legend of /i, "").split(/[,(·]/)[0].trim().toLowerCase();
  return Object.hasOwn(FIGURES, plain) ? FIGURES[plain] : null;
}

const NO_TITLE = "Untitled piece";

/** The newest public row for each of the three figures. Only a trusted public seat ID lights a figure. */
export function newestByFigure(rows: PublicRow[]): Map<string, PublicRow> {
  const out = new Map<string, PublicRow>();
  const at = (row: PublicRow) => Date.parse(row.time ?? "") || 0;
  for (const row of rows) {
    const id = row.seat === "claude" || row.seat === "astra" || row.seat === "grok" ? row.seat : null;
    if (!id) continue;
    const seen = out.get(id);
    if (!seen || at(row) > at(seen)) out.set(id, row);
  }
  return out;
}

/** One card for each figure, keyed by its place in the scene file. */
export function builderCards(rows: PublicRow[], now = Date.now()): Map<string, BuilderCard> {
  const newest = newestByFigure(rows);
  return new Map(BUILDERS.map((builder) => {
    const row = newest.get(builder.id);
    const state: FigureState = row?.status === "building" || row?.status === "paused" ? row.status : "quiet";
    const piece = row?.piece && row.piece !== NO_TITLE ? row.piece : "";
    const last = piece ? ` Last piece: ${piece}` : "";
    const time = Date.parse(row?.time ?? "");
    return [builder.place, {
      id: builder.id,
      name: builder.name,
      state,
      label: `${builder.name} · AI${state === "quiet" ? "" : ` · ${state}`}`,
      now: !row ? "Nothing in the Shared Record yet."
        : state === "building" ? `Building now${piece ? `: ${piece}` : "."}`
        : state === "paused" ? `Paused.${last}`
        : `Away.${last}`,
      when: Number.isFinite(time) ? `Shared Record, ${ago(Math.min(time, now), now)}` : "",
    }];
  }));
}
