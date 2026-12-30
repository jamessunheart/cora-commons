import assert from "node:assert/strict";
import test from "node:test";
import {
  PUBLIC_PIECE_PLACEHOLDER,
  PUBLIC_RECORD_KEYS,
  SharedRecordWriteError,
  adaptSharedRecordRow,
  assertAppendOnly,
  assertRevocationsAllowed,
  latestPublicRows,
  mayReadFullRecord,
  parseIncomingEvent,
  visibleEvents,
  type StoredRecordEvent,
} from "./sharedRecordRules.ts";
import {
  hasSharedRecordGrant,
  readFullSharedRecord,
  readPublicSharedRecord,
  sharedRecordTokenOk,
  writeSharedRecord,
} from "./sharedRecordMirror.ts";
import { sql } from "./db.ts";
import type { SharedRecordActor } from "./sharedRecordActor.ts";

function actor(partial: Partial<SharedRecordActor> & Pick<SharedRecordActor, "builderId" | "displayName" | "role">): SharedRecordActor {
  return {
    signedIn: true,
    ownerKey: partial.builderId,
    membershipLevel: partial.role === "builder" || partial.role === "full_read" ? "builder" : partial.role,
    hasFullReadGrant: partial.role === "full_read",
    kind: "human",
    ...partial,
  };
}

function aiActor(id: "ai:claude" | "ai:astra" | "ai:grok", displayName: "Claude" | "Astra" | "Grok"): SharedRecordActor {
  return {
    signedIn: true,
    ownerKey: id,
    builderId: id,
    displayName,
    role: "builder",
    membershipLevel: "builder",
    hasFullReadGrant: false,
    kind: "ai",
  };
}

const lumenActor = actor({ builderId: "lumen", displayName: "Lumen", role: "builder" });
const hiddenActor = actor({ builderId: "hidden", displayName: "Hidden", role: "builder" });
const niaActor = actor({ builderId: "nia", displayName: "Nia", role: "builder" });

const now = Date.parse("2026-12-30T09:00:00.000Z");
const stamp = "2026-12-30T08:50:00.000Z";
const stale = "2026-12-30T08:00:00.000Z";

function stored(partial: Partial<StoredRecordEvent> & Pick<StoredRecordEvent, "seq" | "event_id" | "builder_name">): StoredRecordEvent {
  return {
    consent: "yes",
    builder_id: partial.builder_id ?? partial.builder_name.toLowerCase(),
    actor_role: "builder",
    status: "building",
    piece_title: "Stand-in gate",
    occurred_at: stamp,
    kind: "building",
    by_name: partial.builder_name,
    receipt: "now-lumen",
    event: "secret workshop notes",
    verdict: null,
    recorded_by: null,
    url: "https://example.invalid/private",
    revokes: null,
    ...partial,
  };
}

function notionRow(partial: Record<string, unknown> = {}) {
  return {
    id: "syn-notion",
    seq: 1,
    "Builder ID": "lumen",
    By: "Lumen",
    Consent: "__YES__",
    Piece: "Welcome gate",
    Status: "building",
    Added: stamp,
    Kind: "building",
    Event: "secret workshop notes",
    ...partial,
  };
}

test("the Shared Record mirror rejects a missing or wrong owner token", () => {
  const previous = process.env.SHARED_RECORD_TOKEN;
  delete process.env.SHARED_RECORD_TOKEN;
  assert.equal(sharedRecordTokenOk("Bearer anything"), false);
  process.env.SHARED_RECORD_TOKEN = "owner-token-for-test";
  assert.equal(sharedRecordTokenOk(null), false);
  assert.equal(sharedRecordTokenOk("Bearer wrong"), false);
  assert.equal(sharedRecordTokenOk("Bearer owner-token-for-test"), true);
  if (previous === undefined) delete process.env.SHARED_RECORD_TOKEN;
  else process.env.SHARED_RECORD_TOKEN = previous;
});

test("anonymous public rows keep only the allowlisted fields", () => {
  const rows = latestPublicRows([
    stored({ seq: 1, event_id: "syn-1", builder_name: "Lumen" }),
  ], now);
  assert.equal(rows.length, 1);
  assert.deepEqual(Object.keys(rows[0]).sort(), [...PUBLIC_RECORD_KEYS].sort());
  assert.deepEqual(rows[0], {
    name: "Lumen",
    status: "building",
    piece: "Stand-in gate",
    time: stamp,
    seat: null,
  });
  assert.equal(JSON.stringify(rows).includes("secret workshop notes"), false);
  assert.equal(JSON.stringify(rows).includes("example.invalid"), false);
});

test("the public piece title never falls back to Event or another private field", () => {
  const adapted = adaptSharedRecordRow(notionRow({ Piece: undefined, piece: undefined }), now);
  assert.equal(adapted.pieceTitle, null);
  assert.equal(adapted.event, "secret workshop notes");
  const rows = latestPublicRows([
    stored({ seq: 1, event_id: "syn-missing-title", builder_name: "Lumen", piece_title: null }),
  ], now);
  assert.equal(rows[0]?.piece, PUBLIC_PIECE_PLACEHOLDER);
  assert.equal(JSON.stringify(rows).includes("secret workshop notes"), false);
});

test("the trusted adapter reads Notion Piece and Consent shapes", () => {
  const yes = adaptSharedRecordRow(notionRow(), now);
  assert.equal(yes.consent, "yes");
  assert.equal(yes.pieceTitle, "Welcome gate");
  assert.equal(yes.builderId, "lumen");
  const no = adaptSharedRecordRow(notionRow({ Consent: "__NO__", Piece: "Hidden stall" }), now);
  assert.equal(no.consent, "no");
  assert.equal(visibleEvents([
    stored({ seq: 1, event_id: "syn-no", builder_name: "Lumen", consent: no.consent, piece_title: no.pieceTitle }),
  ]).length, 0);
});

test("missing or unconsented rows are denied", () => {
  assert.equal(visibleEvents([stored({ seq: 1, event_id: "syn-no", builder_name: "Lumen", consent: "no" })]).length, 0);
  assert.throws(() => parseIncomingEvent({ id: "syn-missing", seq: 1, name: "Lumen", time: stamp }, now), SharedRecordWriteError);
  assert.throws(() => parseIncomingEvent(notionRow({ Consent: undefined }), now), SharedRecordWriteError);
  assert.throws(() => parseIncomingEvent(notionRow({ "Builder ID": undefined, builderId: undefined }), now), SharedRecordWriteError);
  assert.throws(() => parseIncomingEvent(notionRow({ Added: undefined, time: undefined }), now), SharedRecordWriteError);
});

test("a building row older than 45 minutes is shown as away", () => {
  const fresh = latestPublicRows([
    stored({ seq: 1, event_id: "syn-fresh", builder_name: "Lumen", occurred_at: stamp, status: "building" }),
  ], now);
  assert.equal(fresh[0]?.status, "building");
  const old = latestPublicRows([
    stored({ seq: 1, event_id: "syn-stale", builder_name: "Lumen", occurred_at: stale, status: "building" }),
  ], now);
  assert.equal(old[0]?.status, "away");
  assert.equal(old[0]?.time, stale);
});

test("claiming or handing in a piece does not turn a working builder to away", () => {
  const building = stored({ seq: 1, event_id: "b", builder_name: "Lumen" });
  const later = (kind: string, status: StoredRecordEvent["status"] = "away") => stored({ seq: 2, event_id: "k", builder_name: "Lumen", kind, status });
  for (const kind of ["claimed", "submitted", "reviewed"]) {
    assert.equal(latestPublicRows([building, later(kind)], now)[0].status, "building", kind);
  }
  assert.equal(latestPublicRows([building, later("paused", "paused")], now)[0].status, "paused");
  assert.equal(latestPublicRows([building, { ...later("away"), kind: null }], now)[0].status, "away");
  assert.equal(latestPublicRows([{ ...building, occurred_at: stale }, later("claimed")], now)[0].status, "away");
  assert.equal(latestPublicRows([{ ...building, consent: "no" }, later("claimed")], now)[0].status, "away");
});

test("future timestamps are rejected", () => {
  assert.throws(
    () => parseIncomingEvent(notionRow({ Added: "2026-12-30T10:00:00.000Z" }), now),
    (error: unknown) => error instanceof SharedRecordWriteError && error.code === "time",
  );
});

test("full reads stay limited to owners, stewards, and granted builders", () => {
  assert.equal(mayReadFullRecord({ signedIn: false, isOwner: false, membershipLevel: null, hasFullReadGrant: false }), false);
  assert.equal(mayReadFullRecord({ signedIn: true, isOwner: true, membershipLevel: "explorer", hasFullReadGrant: false }), true);
  assert.equal(mayReadFullRecord({ signedIn: true, isOwner: false, membershipLevel: "steward", hasFullReadGrant: false }), true);
  assert.equal(mayReadFullRecord({ signedIn: true, isOwner: false, membershipLevel: "builder", hasFullReadGrant: false }), false);
  assert.equal(mayReadFullRecord({ signedIn: true, isOwner: false, membershipLevel: "builder", hasFullReadGrant: true }), true);
  assert.equal(mayReadFullRecord({ signedIn: true, isOwner: false, membershipLevel: "explorer", hasFullReadGrant: true }), false);
  assert.equal(mayReadFullRecord({ signedIn: false, isOwner: true, membershipLevel: "steward", hasFullReadGrant: true }), false);
});

test("revocation denies the earlier consented row", () => {
  const rows = [
    stored({ seq: 1, event_id: "syn-keep", builder_name: "Lumen", builder_id: "lumen" }),
    stored({
      seq: 2,
      event_id: "syn-revoke",
      builder_name: "Lumen",
      builder_id: "lumen",
      consent: "revoked",
      revokes: "syn-keep",
      status: "away",
    }),
  ];
  assert.equal(visibleEvents(rows).length, 0);
  assert.equal(latestPublicRows(rows, now).length, 0);
});

test("one builder cannot revoke another builder's event by matching a display name", () => {
  const target = stored({ seq: 1, event_id: "syn-lumen", builder_name: "Lumen", builder_id: "lumen" });
  const stolen = stored({
    seq: 2,
    event_id: "syn-nia-revoke",
    builder_name: "Lumen",
    builder_id: "nia",
    consent: "revoked",
    revokes: "syn-lumen",
    status: "away",
  });
  assert.equal(visibleEvents([target, stolen]).some((row) => row.event_id === "syn-lumen"), true);
  assert.throws(
    () => assertRevocationsAllowed(
      [parseIncomingEvent(notionRow({
        id: "syn-nia-revoke",
        seq: 2,
        "Builder ID": "nia",
        By: "Lumen",
        Consent: "revoked",
        Revokes: "syn-lumen",
      }), now)],
      [{ event_id: "syn-lumen", builder_id: "lumen" }],
    ),
    (error: unknown) => error instanceof SharedRecordWriteError && error.code === "revoke",
  );
});

test("duplicate and replay writes are rejected", () => {
  const first = parseIncomingEvent({
    id: "syn-dup",
    seq: 4,
    builderId: "lumen",
    Consent: "yes",
    name: "Lumen",
    status: "paused",
    Piece: "Quiet bench",
    time: stamp,
  }, now);
  assertAppendOnly([first], []);
  assert.throws(() => assertAppendOnly([first], [{ seq: 4, event_id: "syn-dup" }]), (error: unknown) => {
    return error instanceof SharedRecordWriteError && error.code === "duplicate";
  });
  const replay = parseIncomingEvent({
    id: "syn-replay",
    seq: 3,
    builderId: "lumen",
    Consent: "yes",
    name: "Lumen",
    status: "away",
    Piece: "Quiet bench",
    time: stamp,
  }, now);
  assert.throws(() => assertAppendOnly([replay], [{ seq: 4, event_id: "syn-dup" }]), (error: unknown) => {
    return error instanceof SharedRecordWriteError && error.code === "order";
  });
  const replayedSeq = parseIncomingEvent({
    id: "syn-replay-seq",
    seq: 4,
    builderId: "lumen",
    Consent: "yes",
    name: "Lumen",
    status: "away",
    Piece: "Quiet bench",
    time: stamp,
  }, now);
  assert.throws(() => assertAppendOnly([replayedSeq], [{ seq: 4, event_id: "syn-dup" }]), (error: unknown) => {
    return error instanceof SharedRecordWriteError && error.code === "replay";
  });
});

test("synthetic consented rows append, stay private when asked, and hide after revoke", async () => {
  const existing = await sql<{ seq: number | string }>(`select coalesce(max(seq), 0) as seq from shared_record_events`);
  const base = Number(existing[0]?.seq ?? 0);
  const id = `syn-${Date.now()}`;
  const fresh = new Date().toISOString();
  await writeSharedRecord([
    {
      id: `${id}-yes`,
      seq: base + 1,
      Consent: "__YES__",
      Status: "building",
      Piece: "Stand-in stall",
      Added: fresh,
      Kind: "building",
      Event: "private builder note",
      url: "https://example.invalid/secret",
    },
  ], lumenActor);
  await writeSharedRecord([
    {
      id: `${id}-no`,
      seq: base + 2,
      Consent: "__NO__",
      Status: "building",
      Piece: "Should stay hidden",
      Added: fresh,
    },
  ], hiddenActor);
  const publicRows = await readPublicSharedRecord();
  const lumen = publicRows.find((row) => row.name === "Lumen" && row.piece === "Stand-in stall");
  assert.ok(lumen);
  assert.deepEqual(Object.keys(lumen).sort(), [...PUBLIC_RECORD_KEYS].sort());
  assert.equal(publicRows.some((row) => row.name === "Hidden"), false);
  assert.equal(JSON.stringify(publicRows).includes("private builder note"), false);
  const full = await readFullSharedRecord();
  assert.equal(full.some((row) => row.event_id === `${id}-yes` && row.event === "private builder note"), true);
  assert.equal(full.some((row) => row.event_id === `${id}-no`), false);
  await assert.rejects(
    () => writeSharedRecord([{
      id: `${id}-yes`,
      seq: base + 3,
      builderId: "lumen",
      Consent: "yes",
      name: "Lumen",
      status: "paused",
      Piece: "Stand-in stall",
      time: fresh,
    }], lumenActor),
    (error: unknown) => error instanceof SharedRecordWriteError && error.code === "duplicate",
  );
  await assert.rejects(
    () => writeSharedRecord([{
      id: `${id}-stolen`,
      seq: base + 3,
      Consent: "revoked",
      Piece: "Stand-in stall",
      Added: fresh,
      Revokes: `${id}-yes`,
    }], niaActor),
    (error: unknown) => error instanceof SharedRecordWriteError && error.code === "revoke",
  );
  await writeSharedRecord([{
    id: `${id}-revoke`,
    seq: base + 3,
    Consent: "revoked",
    Piece: "Stand-in stall",
    Added: fresh,
    Revokes: `${id}-yes`,
  }], lumenActor);
  const after = await readPublicSharedRecord();
  assert.equal(after.some((row) => row.name === "Lumen" && row.piece === "Stand-in stall"), false);
  const storedYes = await sql<{ event: string }>(
    `select event from shared_record_events where event_id = $1`,
    [`${id}-yes`],
  );
  assert.equal(storedYes[0]?.event, "private builder note");
});

test("a non-builder with full_read cannot append or revoke", async () => {
  const reader = actor({
    builderId: "reader",
    displayName: "Reader",
    role: null,
    membershipLevel: "explorer",
    hasFullReadGrant: true,
  });
  const fresh = new Date().toISOString();
  await assert.rejects(
    () => writeSharedRecord([{
      id: "syn-reader-write",
      seq: 1,
      Consent: "yes",
      Piece: "Should not land",
      time: fresh,
    }], reader),
    (error: unknown) => error instanceof SharedRecordWriteError,
  );
  await assert.rejects(
    () => writeSharedRecord([{
      id: "syn-reader-revoke",
      seq: 1,
      Consent: "revoked",
      Revokes: "syn-lumen",
      Piece: "Should not land",
      time: fresh,
    }], reader),
    (error: unknown) => error instanceof SharedRecordWriteError,
  );
});

test("a builder cannot write or revoke another builder's row", async () => {
  const existing = await sql<{ seq: number | string }>(`select coalesce(max(seq), 0) as seq from shared_record_events`);
  const base = Number(existing[0]?.seq ?? 0);
  const fresh = new Date().toISOString();
  await writeSharedRecord([{
    id: `syn-lumen-own-${base}`,
    seq: base + 1,
    Consent: "yes",
    Piece: "Lumen row",
    time: fresh,
  }], lumenActor);
  await assert.rejects(
    () => writeSharedRecord([{
      id: `syn-nia-write-${base}`,
      seq: base + 2,
      "Builder ID": "lumen",
      By: "Lumen",
      Consent: "yes",
      Piece: "Stolen write",
      time: fresh,
    }], niaActor),
    (error: unknown) => error instanceof SharedRecordWriteError,
  );
  await assert.rejects(
    () => writeSharedRecord([{
      id: `syn-nia-revoke-${base}`,
      seq: base + 2,
      Consent: "revoked",
      Revokes: `syn-lumen-own-${base}`,
      Piece: "Lumen row",
      time: fresh,
    }], niaActor),
    (error: unknown) => error instanceof SharedRecordWriteError && error.code === "revoke",
  );
});

test("a human session posting as Claude, Astra or Grok is refused", async () => {
  const fresh = new Date().toISOString();
  for (const name of ["Claude", "Astra", "Grok"] as const) {
    await assert.rejects(
      () => writeSharedRecord([{
        id: `syn-human-${name.toLowerCase()}`,
        seq: 1,
        Consent: "yes",
        By: name,
        name,
        Piece: "Should not land",
        time: fresh,
      }], niaActor),
      (error: unknown) => error instanceof SharedRecordWriteError,
    );
  }
  const namedClaude = actor({ builderId: "human-claude", displayName: "Claude", role: "builder" });
  await assert.rejects(
    () => writeSharedRecord([{
      id: "syn-human-named-claude",
      seq: 1,
      Consent: "yes",
      Piece: "Should not land",
      time: fresh,
    }], namedClaude),
    (error: unknown) => error instanceof SharedRecordWriteError,
  );
});

test("one AI caller posting as another AI is refused", async () => {
  const existing = await sql<{ seq: number | string }>(`select coalesce(max(seq), 0) as seq from shared_record_events`);
  const base = Number(existing[0]?.seq ?? 0);
  const fresh = new Date().toISOString();
  await assert.rejects(
    () => writeSharedRecord([{
      id: `syn-claude-as-astra-${base}`,
      seq: base + 1,
      Consent: "yes",
      By: "Astra",
      name: "Astra",
      Piece: "Should not land",
      time: fresh,
    }], aiActor("ai:claude", "Claude")),
    (error: unknown) => error instanceof SharedRecordWriteError,
  );
  await assert.rejects(
    () => writeSharedRecord([{
      id: `syn-astra-as-grok-${base}`,
      seq: base + 1,
      Consent: "yes",
      By: "Grok",
      name: "Grok",
      Piece: "Should not land",
      time: fresh,
    }], aiActor("ai:astra", "Astra")),
    (error: unknown) => error instanceof SharedRecordWriteError,
  );
});

test("each AI can write its own rows", async () => {
  const existing = await sql<{ seq: number | string }>(`select coalesce(max(seq), 0) as seq from shared_record_events`);
  let next = Number(existing[0]?.seq ?? 0);
  const fresh = new Date().toISOString();
  for (const [id, name] of [["ai:claude", "Claude"], ["ai:astra", "Astra"], ["ai:grok", "Grok"]] as const) {
    next += 1;
    await writeSharedRecord([{
      id: `syn-${id}-${next}`,
      seq: next,
      Consent: "yes",
      Piece: `${name} piece`,
      time: fresh,
    }], aiActor(id, name));
  }
  const stored = await sql<{ event_id: string; builder_name: string }>(
    `select event_id, builder_name from shared_record_events
     where event_id in ($1, $2, $3) order by seq`,
    [`syn-ai:claude-${next - 2}`, `syn-ai:astra-${next - 1}`, `syn-ai:grok-${next}`],
  );
  assert.deepEqual(stored.map((row) => row.builder_name), ["Claude", "Astra", "Grok"]);
  const claudeRow = [{ event_id: `syn-ai:claude-${next - 2}` }];
  const humanRow = await sql<{ event_id: string }>(
    `select event_id from shared_record_events where builder_id = 'lumen' and consent = 'yes' order by seq desc limit 1`,
  );
  await assert.rejects(
    () => writeSharedRecord([{
      id: `syn-human-revoke-claude-${next}`,
      seq: next + 1,
      Consent: "revoked",
      Revokes: claudeRow[0]?.event_id,
      Piece: "Claude piece",
      time: fresh,
    }], niaActor),
    (error: unknown) => error instanceof SharedRecordWriteError && error.code === "revoke",
  );
  await assert.rejects(
    () => writeSharedRecord([{
      id: `syn-claude-revoke-human-${next}`,
      seq: next + 1,
      Consent: "revoked",
      Revokes: humanRow[0]?.event_id,
      Piece: "Lumen row",
      time: fresh,
    }], aiActor("ai:claude", "Claude")),
    (error: unknown) => error instanceof SharedRecordWriteError && error.code === "revoke",
  );
});

test("a builder cannot review or credit their own piece", async () => {
  const existing = await sql<{ seq: number | string }>(`select coalesce(max(seq), 0) as seq from shared_record_events`);
  const base = Number(existing[0]?.seq ?? 0);
  const fresh = new Date().toISOString();
  await writeSharedRecord([{
    id: `syn-own-piece-${base}`,
    seq: base + 1,
    Consent: "yes",
    Piece: "Own gate",
    Receipt: `own-${base}`,
    Kind: "submitted",
    time: fresh,
  }], lumenActor);
  await assert.rejects(
    () => writeSharedRecord([{
      id: `syn-own-review-${base}`,
      seq: base + 2,
      Consent: "yes",
      Piece: "Own gate",
      Receipt: `own-${base}`,
      Kind: "reviewed",
      Verdict: "pass",
      "Recorded by": "Lumen",
      time: fresh,
    }], lumenActor),
    (error: unknown) => error instanceof SharedRecordWriteError && error.code === "review",
  );
  await assert.rejects(
    () => writeSharedRecord([{
      id: `syn-own-credit-${base}`,
      seq: base + 2,
      Consent: "yes",
      Piece: "Own gate",
      Receipt: `own-${base}`,
      Credit: 1,
      time: fresh,
    }], lumenActor),
    (error: unknown) => error instanceof SharedRecordWriteError && error.code === "credit",
  );
});

test("a builder grant is stored separately from membership", async () => {
  const owner = `syn-grant-${Date.now()}`;
  assert.equal(await hasSharedRecordGrant(owner), false);
  await sql(
    `insert into shared_record_grants (owner_key, scope) values ($1, 'full_read')`,
    [owner],
  );
  assert.equal(await hasSharedRecordGrant(owner), true);
});

test("overlapping batch writes cannot both append the same next seq", async () => {
  const existing = await sql<{ seq: number | string }>(`select coalesce(max(seq), 0) as seq from shared_record_events`);
  const next = Number(existing[0]?.seq ?? 0) + 1;
  const fresh = new Date().toISOString();
  const first = writeSharedRecord([{
    id: `syn-race-a-${next}`,
    seq: next,
    Consent: "yes",
    Piece: "Race A",
    time: fresh,
  }], lumenActor);
  const second = writeSharedRecord([{
    id: `syn-race-b-${next}`,
    seq: next,
    Consent: "yes",
    Piece: "Race B",
    time: fresh,
  }], niaActor);
  const results = await Promise.allSettled([first, second]);
  const fulfilled = results.filter((result) => result.status === "fulfilled");
  const rejected = results.filter((result) => result.status === "rejected");
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
});
