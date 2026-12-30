/** Consent, public allowlist, freshness, and append-only checks for the Shared Record mirror. */

export const PUBLIC_RECORD_KEYS = ["name", "status", "piece", "time", "seat"] as const;
export const PUBLIC_STATUSES = ["building", "paused", "away"] as const;
export const PUBLIC_PIECE_PLACEHOLDER = "Untitled piece";
export const BUILDING_FRESH_MS = 45 * 60 * 1000;
export const ACTOR_ROLES = ["builder", "steward", "owner"] as const;

export type ConsentValue = "yes" | "no" | "revoked";
export type PublicStatus = (typeof PUBLIC_STATUSES)[number];
export type ActorRole = (typeof ACTOR_ROLES)[number];
export type PublicRecordRow = {
  name: string;
  status: PublicStatus;
  piece: string;
  time: string;
  seat: "claude" | "astra" | "grok" | null;
};

export type StoredRecordEvent = {
  seq: number;
  event_id: string;
  consent: ConsentValue;
  builder_id: string;
  builder_name: string;
  actor_role: ActorRole;
  status: PublicStatus | null;
  piece_title: string | null;
  occurred_at: string;
  kind: string | null;
  by_name: string | null;
  receipt: string | null;
  event: string | null;
  verdict: string | null;
  recorded_by: string | null;
  url: string | null;
  revokes: string | null;
};

export type IncomingRecordEvent = {
  seq: number;
  eventId: string;
  consent: ConsentValue;
  builderId: string;
  builderName: string;
  actorRole: ActorRole;
  status: PublicStatus;
  pieceTitle: string | null;
  occurredAt: string;
  kind: string | null;
  byName: string | null;
  receipt: string | null;
  event: string | null;
  verdict: string | null;
  recordedBy: string | null;
  url: string | null;
  revokes: string | null;
};

export class SharedRecordWriteError extends Error {
  code: "record_rows" | "consent" | "duplicate" | "replay" | "order" | "event" | "revoke" | "time" | "review" | "credit";
  constructor(code: SharedRecordWriteError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

const text = (value: unknown, max: number): string | null => {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim().slice(0, max);
  return clean || null;
};

/** The only place Notion Consent values are normalized. */
function consentFromAdapter(value: unknown): ConsentValue | null {
  if (value === "__YES__" || value === "yes" || value === true || value === "true") return "yes";
  if (value === "__NO__" || value === "no" || value === false || value === "false") return "no";
  if (value === "revoked" || value === "__REVOKED__") return "revoked";
  return null;
}

function actorRoleOf(value: unknown): ActorRole {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (raw === "steward" || raw === "owner") return raw;
  return "builder";
}

export function publicStatusOf(value: unknown, kind?: unknown): PublicStatus {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (raw === "building" || raw === "paused" || raw === "away") return raw;
  const fromKind = typeof kind === "string" ? kind.trim().toLowerCase() : "";
  if (fromKind === "building") return "building";
  if (fromKind === "paused") return "paused";
  return "away";
}

export function sourceTimeOf(value: string, now = Date.now()): number {
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return now;
  return Math.min(parsed, now);
}

export function publicStatusAt(row: Pick<StoredRecordEvent, "status" | "kind" | "occurred_at">, now = Date.now()): PublicStatus {
  const status = publicStatusOf(row.status, row.kind);
  if (status !== "building") return status;
  return now - sourceTimeOf(row.occurred_at, now) > BUILDING_FRESH_MS ? "away" : "building";
}

export function mayReadFullRecord(input: {
  signedIn: boolean;
  isOwner: boolean;
  membershipLevel: string | null;
  hasFullReadGrant: boolean;
}): boolean {
  if (!input.signedIn) return false;
  if (input.isOwner) return true;
  if (input.membershipLevel === "steward") return true;
  return input.membershipLevel === "builder" && input.hasFullReadGrant;
}

export function mayRevoke(input: {
  actorId: string;
  actorRole: ActorRole;
  targetOwnerId: string | null;
}): boolean {
  if (input.actorRole === "owner" || input.actorRole === "steward") return true;
  return Boolean(input.targetOwnerId) && input.actorId === input.targetOwnerId;
}

export function publicPieceOf(title: string | null | undefined): string {
  const clean = typeof title === "string" ? title.replace(/\s+/g, " ").trim() : "";
  return clean || PUBLIC_PIECE_PLACEHOLDER;
}

export function publicViewOf(row: StoredRecordEvent, now = Date.now()): PublicRecordRow {
  const seat = row.builder_id === "ai:claude" || row.builder_id === "ai:astra" || row.builder_id === "ai:grok"
    ? row.builder_id.slice(3) as "claude" | "astra" | "grok"
    : null;
  return {
    name: row.builder_name,
    status: publicStatusAt(row, now),
    piece: publicPieceOf(row.piece_title),
    time: new Date(sourceTimeOf(row.occurred_at, now)).toISOString(),
    seat,
  };
}

export function visibleEvents(rows: StoredRecordEvent[]): StoredRecordEvent[] {
  const byId = new Map(rows.map((row) => [row.event_id, row]));
  const revokedIds = new Set<string>();
  for (const row of rows) {
    if (row.consent !== "revoked" || !row.revokes) continue;
    const target = byId.get(row.revokes);
    if (!target) continue;
    if (!mayRevoke({ actorId: row.builder_id, actorRole: row.actor_role, targetOwnerId: target.builder_id })) continue;
    revokedIds.add(target.event_id);
  }
  return rows.filter((row) => row.consent === "yes" && !revokedIds.has(row.event_id));
}

/** Rows about a piece of work. They say nothing about whether the builder is still at it. */
const WORK_KINDS = new Set(["claimed", "submitted", "reviewed", "handoff", "done", "withdrawn", "revoked", "asked", "joined", "meeting"]);

const saysPresence = (row: StoredRecordEvent): boolean =>
  publicStatusOf(row.status, row.kind) !== "away" || !WORK_KINDS.has((row.kind ?? "").trim().toLowerCase());

/** The row that is true for one builder now: a fresh "building" holds until they pause, whatever work rows follow it. */
function currentRow(mine: StoredRecordEvent[], now: number): StoredRecordEvent {
  const ordered = [...mine].sort((a, b) => b.seq - a.seq);
  const said = ordered.find(saysPresence);
  return said && publicStatusAt(said, now) === "building" ? said : ordered[0];
}

export function latestPublicRows(rows: StoredRecordEvent[], now = Date.now()): PublicRecordRow[] {
  const byBuilder = new Map<string, StoredRecordEvent[]>();
  for (const row of visibleEvents(rows)) {
    const mine = byBuilder.get(row.builder_id);
    if (mine) mine.push(row);
    else byBuilder.set(row.builder_id, [row]);
  }
  return [...byBuilder.values()]
    .map((mine) => currentRow(mine, now))
    .sort((a, b) => a.builder_name.localeCompare(b.builder_name))
    .map((row) => publicViewOf(row, now));
}

/** Trusted adapter for Notion Shared Record shapes and already-normalized writes. */
export function adaptSharedRecordRow(item: unknown, now = Date.now()): IncomingRecordEvent {
  if (!item || typeof item !== "object") {
    throw new SharedRecordWriteError("event", "Each Shared Record write needs an event object.");
  }
  const row = item as Record<string, unknown>;
  const consent = consentFromAdapter(row.Consent ?? row.consent);
  if (!consent) throw new SharedRecordWriteError("consent", "Each Shared Record write needs a Consent field.");
  const eventId = text(row.id, 80) ?? text(row["Event ID"], 80) ?? text(row.eventId, 80);
  const seqRaw = row.seq ?? row.Seq ?? row["Event seq"];
  const seq = typeof seqRaw === "number" ? seqRaw : typeof seqRaw === "string" ? Number(seqRaw) : NaN;
  if (!eventId || !Number.isInteger(seq) || seq < 1) {
    throw new SharedRecordWriteError("event", "Each Shared Record write needs an immutable event id and an ordered seq.");
  }
  const builderId = text(row["Builder ID"], 80) ?? text(row.builderId, 80) ?? text(row.builder_id, 80);
  const builderName = text(row.name, 80) ?? text(row.By, 80) ?? text(row.builder, 80);
  const occurred = text(row.time, 40) ?? text(row.Added, 40);
  if (!builderId || !builderName || !occurred || Number.isNaN(Date.parse(occurred))) {
    throw new SharedRecordWriteError("event", "Each Shared Record write needs a builder id, a builder name, and a time.");
  }
  const occurredMs = Date.parse(occurred);
  if (occurredMs > now) {
    throw new SharedRecordWriteError("time", "Shared Record times cannot be in the future.");
  }
  return {
    seq,
    eventId,
    consent,
    builderId,
    builderName,
    actorRole: actorRoleOf(row.Role ?? row.actorRole ?? row.actor_role),
    status: publicStatusOf(row.status ?? row.Status, row.Kind),
    pieceTitle: text(row.Piece, 160) ?? text(row.piece, 160),
    occurredAt: new Date(occurredMs).toISOString(),
    kind: text(row.Kind, 40),
    byName: text(row.By, 80) ?? builderName,
    receipt: text(row.Receipt, 80),
    event: text(row.Event, 400),
    verdict: text(row.Verdict, 40) ?? text(row.verdict, 40),
    recordedBy: text(row["Recorded by"], 80) ?? text(row.recordedBy, 80) ?? text(row.recorded_by, 80),
    url: text(row.url, 240),
    revokes: text(row.revokes, 80) ?? text(row.Revokes, 80),
  };
}

export function parseIncomingEvent(item: unknown, now = Date.now()): IncomingRecordEvent {
  return adaptSharedRecordRow(item, now);
}

export function assertAppendOnly(
  incoming: IncomingRecordEvent[],
  existing: { seq: number; event_id: string }[],
): void {
  const ids = new Set(existing.map((row) => row.event_id));
  const seqs = new Set(existing.map((row) => row.seq));
  let last = existing.reduce((max, row) => Math.max(max, row.seq), 0);
  const seenIds = new Set<string>();
  const seenSeqs = new Set<number>();
  for (const row of incoming) {
    if (ids.has(row.eventId) || seenIds.has(row.eventId)) {
      throw new SharedRecordWriteError("duplicate", "That Shared Record event id is already stored.");
    }
    if (seqs.has(row.seq) || seenSeqs.has(row.seq)) {
      throw new SharedRecordWriteError("replay", "That Shared Record seq is already stored.");
    }
    if (row.seq <= last) {
      throw new SharedRecordWriteError("order", "Shared Record writes must append a new ordered event.");
    }
    seenIds.add(row.eventId);
    seenSeqs.add(row.seq);
    last = row.seq;
  }
}

export function pieceKey(row: { receipt: string | null; pieceTitle: string | null }): string | null {
  return row.receipt || row.pieceTitle;
}

export function isReviewWrite(row: Pick<IncomingRecordEvent, "kind" | "verdict">): boolean {
  const kind = row.kind?.trim().toLowerCase() ?? "";
  return kind === "reviewed" || kind === "review" || Boolean(row.verdict);
}

export function isCreditWrite(item: unknown): boolean {
  if (!item || typeof item !== "object") return false;
  const row = item as Record<string, unknown>;
  return row.Credit != null || row.credit != null || row.credits != null || row.Credits != null;
}

/** Credit stays closed unless the server itself verified an independent reviewer. */
export function mayAwardSharedRecordCredit(input: {
  independentReviewerVerified: boolean;
  reviewerId: string;
  makerId: string | null;
}): boolean {
  if (!input.independentReviewerVerified) return false;
  if (!input.makerId || input.reviewerId === input.makerId) return false;
  return true;
}

export function assertReviewsAllowed(
  incoming: IncomingRecordEvent[],
  existing: { receipt: string | null; piece_title: string | null; builder_id: string; kind: string | null }[],
  actor: { builderId: string; role: string | null },
): void {
  const makers = new Map<string, string>();
  for (const row of existing) {
    const key = row.receipt || row.piece_title;
    if (!key || makers.has(key)) continue;
    if (row.kind === "reviewed" || row.kind === "review") continue;
    makers.set(key, row.builder_id);
  }
  for (const row of incoming) {
    if (!isReviewWrite(row)) continue;
    const key = pieceKey(row);
    const makerId = key ? makers.get(key) ?? null : null;
    if (!makerId || makerId === actor.builderId || makerId === row.builderId) {
      throw new SharedRecordWriteError("review", "A builder cannot review or credit their own piece.");
    }
    if (actor.role !== "owner" && actor.role !== "steward") {
      throw new SharedRecordWriteError("review", "A review needs an independent reviewer verified on the server.");
    }
  }
}

export function assertRevocationsAllowed(
  incoming: IncomingRecordEvent[],
  existing: { event_id: string; builder_id: string }[],
): void {
  const owners = new Map(existing.map((row) => [row.event_id, row.builder_id]));
  for (const row of incoming) {
    if (row.consent === "yes" || row.consent === "no") {
      owners.set(row.eventId, row.builderId);
    }
  }
  for (const row of incoming) {
    if (row.consent !== "revoked") continue;
    if (!row.revokes) {
      throw new SharedRecordWriteError("revoke", "A Shared Record revocation needs the event id it revokes.");
    }
    const targetOwnerId = owners.get(row.revokes) ?? null;
    if (!mayRevoke({ actorId: row.builderId, actorRole: row.actorRole, targetOwnerId })) {
      throw new SharedRecordWriteError("revoke", "Only the row owner, a steward, or the world owner can revoke that event.");
    }
  }
}
