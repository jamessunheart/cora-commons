import { timingSafeEqual } from "node:crypto";
import { sql, withTransaction } from "./db";
import {
  SharedRecordWriteError,
  assertAppendOnly,
  assertRevocationsAllowed,
  latestPublicRows,
  parseIncomingEvent,
  visibleEvents,
  type ActorRole,
  type PublicRecordRow,
  type StoredRecordEvent,
} from "./sharedRecordRules";
import {
  actorMayRevokeAny,
  actorMayTouchRow,
  actorMayWrite,
  aiBuilderFromName,
  bindRowToActor,
  clientSpoofsActor,
  type SharedRecordActor,
} from "./sharedRecordActor";
import {
  assertReviewsAllowed,
  isCreditWrite,
  mayAwardSharedRecordCredit,
} from "./sharedRecordRules";

export type { PublicRecordRow, StoredRecordEvent };
export { SharedRecordWriteError };

type EventRow = {
  seq: number | string;
  event_id: string;
  consent: StoredRecordEvent["consent"];
  builder_id: string;
  builder_name: string;
  actor_role: ActorRole;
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
  builder_id: row.builder_id,
  builder_name: row.builder_name,
  actor_role: row.actor_role,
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
    `select seq, event_id, consent, builder_id, builder_name, actor_role, status, piece_title, occurred_at,
            kind, by_name, receipt, event, verdict, recorded_by, url, revokes
     from shared_record_events order by seq asc`,
  );
  return rows.map(asEvent);
}

export async function readPublicSharedRecord(now = Date.now()): Promise<PublicRecordRow[]> {
  return latestPublicRows(await readEvents(), now);
}

export async function readFullSharedRecord(): Promise<StoredRecordEvent[]> {
  return visibleEvents(await readEvents());
}

export { hasSharedRecordGrant } from "./sharedRecordActor";

export function sharedRecordTokenOk(header: string | null): boolean {
  const expected = process.env.SHARED_RECORD_TOKEN?.trim() ?? "";
  if (!expected) return false;
  const got = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function writeSharedRecord(rows: unknown, actor: SharedRecordActor, now = Date.now()): Promise<{ appended: number }> {
  if (!actorMayWrite(actor)) {
    throw new SharedRecordWriteError("event", "Shared Record writes need a signed-in builder, steward, or owner.");
  }
  if (!Array.isArray(rows)) throw new SharedRecordWriteError("record_rows", "Shared Record writes need a rows array.");
  if (rows.some((row) => clientSpoofsActor(row, actor))) {
    throw new SharedRecordWriteError("event", "Shared Record writes cannot take a builder id, name, or role from the request.");
  }
  if (rows.some((row) => isCreditWrite(row)) && !mayAwardSharedRecordCredit({
    independentReviewerVerified: false,
    reviewerId: actor.builderId ?? "",
    makerId: null,
  })) {
    throw new SharedRecordWriteError("credit", "Shared Record credit needs an independent reviewer verified on the server.");
  }
  const incoming = rows.slice(0, 200).map((row) => parseIncomingEvent(bindRowToActor(row, actor), now));
  if (incoming.some((row) => {
    const namedAi = aiBuilderFromName(row.builderName);
    if (actor.kind === "ai") return row.builderId !== actor.builderId || row.builderName !== actor.displayName;
    return Boolean(namedAi);
  })) {
    throw new SharedRecordWriteError("event", "A Shared Record row attributed to an AI builder needs that AI's own caller.");
  }
  return withTransaction(async (query) => {
    await query(`lock table shared_record_events in exclusive mode`);
    const existing = await query<{ seq: number | string; event_id: string; builder_id: string; builder_name: string; receipt: string | null; piece_title: string | null; kind: string | null }>(
      `select seq, event_id, builder_id, builder_name, receipt, piece_title, kind from shared_record_events`,
    );
    assertAppendOnly(
      incoming,
      existing.map((row) => ({ seq: Number(row.seq), event_id: row.event_id })),
    );
    assertRevocationsAllowed(
      incoming,
      existing.map((row) => ({ event_id: row.event_id, builder_id: row.builder_id })),
    );
    for (const row of incoming) {
      if (row.consent !== "revoked" || !row.revokes) continue;
      const target = existing.find((item) => item.event_id === row.revokes);
      if (target && !actorMayTouchRow(actor, target)) {
        throw new SharedRecordWriteError("revoke", "A human session cannot revoke an AI builder's row, and an AI caller cannot revoke a human row.");
      }
    }
    if (!actorMayRevokeAny(actor)) {
      for (const row of incoming) {
        if (row.consent !== "revoked" || !row.revokes) continue;
        const target = existing.find((item) => item.event_id === row.revokes);
        if (target && target.builder_id !== actor.builderId) {
          throw new SharedRecordWriteError("revoke", "A builder can revoke only their own rows.");
        }
      }
    }
    assertReviewsAllowed(
      incoming,
      existing.map((row) => ({ receipt: row.receipt, piece_title: row.piece_title, builder_id: row.builder_id, kind: row.kind })),
      { builderId: actor.builderId ?? "", role: actor.role },
    );
    for (const row of incoming) {
      await query(
        `insert into shared_record_events (
           seq, event_id, consent, builder_id, builder_name, actor_role, status, piece_title, occurred_at,
           kind, by_name, receipt, event, verdict, recorded_by, url, revokes
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [
          row.seq,
          row.eventId,
          row.consent,
          row.builderId,
          row.builderName,
          row.actorRole,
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
  });
}
