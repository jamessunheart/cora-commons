import { timingSafeEqual } from "node:crypto";
import { sql } from "./db";

export type SharedRecordRow = {
  Kind: string;
  By: string;
  Receipt: string;
  Added: string;
  Event: string;
  Verdict?: string;
  "Recorded by"?: string;
  url?: string;
};

type Row = {
  id: string;
  kind: string;
  by_name: string;
  receipt: string | null;
  added: string | Date;
  event: string;
  verdict: string | null;
  recorded_by: string | null;
  url: string | null;
};

const view = (row: Row): SharedRecordRow => ({
  Kind: row.kind,
  By: row.by_name,
  Receipt: row.receipt ?? "",
  Added: new Date(row.added).toISOString(),
  Event: row.event,
  ...(row.verdict ? { Verdict: row.verdict } : {}),
  ...(row.recorded_by ? { "Recorded by": row.recorded_by } : {}),
  ...(row.url ? { url: row.url } : {}),
});

export async function readSharedRecord(): Promise<SharedRecordRow[]> {
  const rows = await sql<Row>(
    `select id, kind, by_name, receipt, added, event, verdict, recorded_by, url
     from shared_record_rows order by added desc limit 200`,
  );
  return rows.map(view);
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim().slice(0, max);
  return clean || null;
}

export function sharedRecordTokenOk(header: string | null): boolean {
  const expected = process.env.SHARED_RECORD_TOKEN?.trim() ?? "";
  if (!expected) return false;
  const got = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function writeSharedRecord(rows: unknown): Promise<SharedRecordRow[]> {
  if (!Array.isArray(rows)) throw new Error("record_rows");
  for (const item of rows.slice(0, 200)) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const kind = text(row.Kind, 40);
    const by = text(row.By, 80);
    const event = text(row.Event, 400);
    const added = text(row.Added, 40);
    if (!kind || !by || !event || !added || Number.isNaN(Date.parse(added))) continue;
    const id = text(row.id, 80) ?? text(row.url, 180) ?? `${kind}:${by}:${added}:${event}`.slice(0, 180);
    await sql(
      `insert into shared_record_rows (id, kind, by_name, receipt, added, event, verdict, recorded_by, url)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       on conflict (id) do update set
         kind = excluded.kind,
         by_name = excluded.by_name,
         receipt = excluded.receipt,
         added = excluded.added,
         event = excluded.event,
         verdict = excluded.verdict,
         recorded_by = excluded.recorded_by,
         url = excluded.url`,
      [
        id,
        kind,
        by,
        text(row.Receipt, 80),
        new Date(added).toISOString(),
        event,
        text(row.Verdict, 40),
        text(row["Recorded by"], 80),
        text(row.url, 240),
      ],
    );
  }
  return readSharedRecord();
}
