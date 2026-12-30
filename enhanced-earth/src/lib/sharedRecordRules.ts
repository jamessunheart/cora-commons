/** Consent, public allowlist, and append-only checks for the Shared Record mirror. */

export const PUBLIC_RECORD_KEYS = ["name", "status", "piece", "time"] as const;
export const PUBLIC_STATUSES = ["building", "paused", "away"] as const;

export type ConsentValue = "yes" | "no" | "revoked";
export type PublicStatus = (typeof PUBLIC_STATUSES)[number];
export type PublicRecordRow = {
  name: string;
  status: PublicStatus;
  piece: string;
  time: string;
};

export type StoredRecordEvent = {
  seq: number;
  event_id: string;
  consent: ConsentValue;
  builder_name: string;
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
  builderName: string;
  status: PublicStatus;
  pieceTitle: string;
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
  code: "record_rows" | "consent" | "duplicate" | "replay" | "order" | "event";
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

export function consentOf(value: unknown): ConsentValue | null {
  if (value === true || value === "yes" || value === "true") return "yes";
  if (value === false || value === "no" || value === "false") return "no";
  if (value === "revoked") return "revoked";
  return null;
}

export function publicStatusOf(value: unknown, kind?: unknown): PublicStatus {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (raw === "building" || raw === "paused" || raw === "away") return raw;
  const fromKind = typeof kind === "string" ? kind.trim().toLowerCase() : "";
  if (fromKind === "building") return "building";
  if (fromKind === "paused") return "paused";
  return "away";
}

export function mayReadFullRecord(input: {
  signedIn: boolean;
  isOwner: boolean;
  membershipLevel: string | null;
}): boolean {
  if (!input.signedIn) return false;
  if (input.isOwner) return true;
  return input.membershipLevel === "builder" || input.membershipLevel === "steward";
}

export function publicViewOf(row: StoredRecordEvent): PublicRecordRow {
  return {
    name: row.builder_name,
    status: publicStatusOf(row.status, row.kind),
    piece: row.piece_title ?? "",
    time: new Date(row.occurred_at).toISOString(),
  };
}

export function visibleEvents(rows: StoredRecordEvent[]): StoredRecordEvent[] {
  const revokedIds = new Set<string>();
  const revokedBuilders = new Map<string, number>();
  for (const row of rows) {
    if (row.consent !== "revoked") continue;
    if (row.revokes) revokedIds.add(row.revokes);
    else revokedBuilders.set(row.builder_name, Math.max(revokedBuilders.get(row.builder_name) ?? 0, row.seq));
  }
  return rows.filter((row) => {
    if (row.consent !== "yes") return false;
    if (revokedIds.has(row.event_id)) return false;
    const cut = revokedBuilders.get(row.builder_name);
    if (cut !== undefined && row.seq <= cut) return false;
    return true;
  });
}

export function latestPublicRows(rows: StoredRecordEvent[]): PublicRecordRow[] {
  const latest = new Map<string, StoredRecordEvent>();
  for (const row of visibleEvents(rows)) {
    const previous = latest.get(row.builder_name);
    if (!previous || row.seq > previous.seq) latest.set(row.builder_name, row);
  }
  return [...latest.values()]
    .sort((a, b) => a.builder_name.localeCompare(b.builder_name))
    .map(publicViewOf);
}

export function parseIncomingEvent(item: unknown): IncomingRecordEvent {
  if (!item || typeof item !== "object") {
    throw new SharedRecordWriteError("event", "Each Shared Record write needs an event object.");
  }
  const row = item as Record<string, unknown>;
  const consent = consentOf(row.Consent ?? row.consent);
  if (!consent) throw new SharedRecordWriteError("consent", "Each Shared Record write needs a Consent field.");
  const eventId = text(row.id, 80) ?? text(row["Event ID"], 80) ?? text(row.eventId, 80);
  const seqRaw = row.seq ?? row.Seq ?? row["Event seq"];
  const seq = typeof seqRaw === "number" ? seqRaw : typeof seqRaw === "string" ? Number(seqRaw) : NaN;
  if (!eventId || !Number.isInteger(seq) || seq < 1) {
    throw new SharedRecordWriteError("event", "Each Shared Record write needs an immutable event id and an ordered seq.");
  }
  const builderName = text(row.name, 80) ?? text(row.By, 80) ?? text(row.builder, 80);
  const occurred = text(row.time, 40) ?? text(row.Added, 40);
  if (!builderName || !occurred || Number.isNaN(Date.parse(occurred))) {
    throw new SharedRecordWriteError("event", "Each Shared Record write needs a builder name and a time.");
  }
  return {
    seq,
    eventId,
    consent,
    builderName,
    status: publicStatusOf(row.status ?? row.Status, row.Kind),
    pieceTitle: text(row.piece, 160) ?? text(row.Event, 160) ?? "",
    occurredAt: new Date(occurred).toISOString(),
    kind: text(row.Kind, 40),
    byName: text(row.By, 80) ?? builderName,
    receipt: text(row.Receipt, 80),
    event: text(row.Event, 400),
    verdict: text(row.Verdict, 40),
    recordedBy: text(row["Recorded by"], 80),
    url: text(row.url, 240),
    revokes: text(row.revokes, 80) ?? text(row.Revokes, 80),
  };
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
    if (seqs.has(row.seq) || seenSeqs.has(row.seq) || row.seq <= last) {
      throw new SharedRecordWriteError(row.seq <= last ? "replay" : "order", "Shared Record writes must append a new ordered event.");
    }
    seenIds.add(row.eventId);
    seenSeqs.add(row.seq);
    last = row.seq;
  }
}
