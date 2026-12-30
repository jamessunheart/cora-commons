import { timingSafeEqual } from "node:crypto";
import { sql } from "./db";
import {
  SharedRecordWriteError,
  assertAppendOnly,
  latestPublicRows,
  parseIncomingEvent,
  visibleEvents,
  type PublicRecordRow,
  type StoredRecordEvent,
} from "./sharedRecordRules";

export type { PublicRecordRow, StoredRecordEvent };
export { SharedRecordWriteError };

type EventRow = {
  seq: number | string;
  event_id: string;
  consent: StoredRecordEvent["consent"];
  builder_name: string;
  status: StoredRecordEvent["status"];
  piece_title: string | null;
  occurred_at: string | Date;
  kind: string | null;
  by_name: string | null;
  receipt: string | null;
  event: string | null;
  verdict: string | null;
  recorded_by: string | null;
  url: string | null;
  revokes: string | null;
};

const asEvent = (row: EventRow): StoredRecordEvent => ({
  seq: Number(row.seq),
  event_id: row.event_id,
  consent: row.consent,
  builder_name: row.builder_name,
  status: row.status,
  piece_title: row.piece_title,
  occurred_at: new Date(row.occurred_at).toISOString(),
  kind: row.kind,
  by_name: row.by_name,
  receipt: row.receipt,
  event: row.event,
  verdict: row.verdict,
  recorded_by: row.recorded_by,
  url: row.url,
  revokes: row.revokes,
});

async function readEvents(): Promise<StoredRecordEvent[]> {
  const rows = await sql<EventRow>(
    `select seq, event_id, consent, builder_name, status, piece_title, occurred_at,
            kind, by_name, receipt, event, verdict, recorded_by, url, revokes
     from shared_record_events order by seq asc`,
  );
  return rows.map(asEvent);
}

export async function readPublicSharedRecord(): Promise<PublicRecordRow[]> {
  return latestPublicRows(await readEvents());
}

export async function readFullSharedRecord(): Promise<StoredRecordEvent[]> {
  return visibleEvents(await readEvents());
}

export function sharedRecordTokenOk(header: string | null): boolean {
  const expected = process.env.SHARED_RECORD_TOKEN?.trim() ?? "";
  if (!expected) return false;
  const got = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function writeSharedRecord(rows: unknown): Promise<{ appended: number }> {
  if (!Array.isArray(rows)) throw new SharedRecordWriteError("record_rows", "Shared Record writes need a rows array.");
  const incoming = rows.slice(0, 200).map(parseIncomingEvent);
  const existing = await sql<{ seq: number | string; event_id: string }>(
    `select seq, event_id from shared_record_events`,
  );
  assertAppendOnly(
    incoming,
    existing.map((row) => ({ seq: Number(row.seq), event_id: row.event_id })),
  );
  for (const row of incoming) {
    await sql(
      `insert into shared_record_events (
         seq, event_id, consent, builder_name, status, piece_title, occurred_at,
         kind, by_name, receipt, event, verdict, recorded_by, url, revokes
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        row.seq,
        row.eventId,
        row.consent,
        row.builderName,
        row.status,
        row.pieceTitle,
        row.occurredAt,
        row.kind,
        row.byName,
        row.receipt,
        row.event,
        row.verdict,
        row.recordedBy,
        row.url,
        row.revokes,
      ],
    );
  }
  return { appended: incoming.length };
}
