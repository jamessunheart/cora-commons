import assert from "node:assert/strict";
import test from "node:test";
import {
  PUBLIC_RECORD_KEYS,
  SharedRecordWriteError,
  assertAppendOnly,
  latestPublicRows,
  mayReadFullRecord,
  parseIncomingEvent,
  visibleEvents,
  type StoredRecordEvent,
} from "./sharedRecordRules.ts";
import {
  readFullSharedRecord,
  readPublicSharedRecord,
  sharedRecordTokenOk,
  writeSharedRecord,
} from "./sharedRecordMirror.ts";
import { sql } from "./db.ts";

const stamp = "2026-12-30T08:00:00.000Z";

function stored(partial: Partial<StoredRecordEvent> & Pick<StoredRecordEvent, "seq" | "event_id" | "builder_name">): StoredRecordEvent {
  return {
    consent: "yes",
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
  ]);
  assert.equal(rows.length, 1);
  assert.deepEqual(Object.keys(rows[0]).sort(), [...PUBLIC_RECORD_KEYS].sort());
  assert.deepEqual(rows[0], {
    name: "Lumen",
    status: "building",
    piece: "Stand-in gate",
    time: stamp,
  });
  assert.equal(JSON.stringify(rows).includes("secret workshop notes"), false);
  assert.equal(JSON.stringify(rows).includes("example.invalid"), false);
});

test("missing or unconsented rows are denied", () => {
  assert.equal(visibleEvents([stored({ seq: 1, event_id: "syn-no", builder_name: "Lumen", consent: "no" })]).length, 0);
  assert.throws(() => parseIncomingEvent({ id: "syn-missing", seq: 1, name: "Lumen", time: stamp }), SharedRecordWriteError);
});

test("full reads stay limited to owners, builders, and stewards", () => {
  assert.equal(mayReadFullRecord({ signedIn: false, isOwner: false, membershipLevel: null }), false);
  assert.equal(mayReadFullRecord({ signedIn: true, isOwner: true, membershipLevel: "explorer" }), true);
  assert.equal(mayReadFullRecord({ signedIn: true, isOwner: false, membershipLevel: "steward" }), true);
  assert.equal(mayReadFullRecord({ signedIn: true, isOwner: false, membershipLevel: "builder" }), true);
  assert.equal(mayReadFullRecord({ signedIn: true, isOwner: false, membershipLevel: "explorer" }), false);
  assert.equal(mayReadFullRecord({ signedIn: false, isOwner: true, membershipLevel: "steward" }), false);
});

test("revocation denies the earlier consented row", () => {
  const rows = [
    stored({ seq: 1, event_id: "syn-keep", builder_name: "Lumen" }),
    stored({ seq: 2, event_id: "syn-revoke", builder_name: "Lumen", consent: "revoked", revokes: "syn-keep", status: "away" }),
  ];
  assert.equal(visibleEvents(rows).length, 0);
  assert.equal(latestPublicRows(rows).length, 0);
});

test("duplicate and replay writes are rejected", () => {
  const first = parseIncomingEvent({
    id: "syn-dup",
    seq: 4,
    Consent: "yes",
    name: "Lumen",
    status: "paused",
    piece: "Quiet bench",
    time: stamp,
  });
  assertAppendOnly([first], []);
  assert.throws(() => assertAppendOnly([first], [{ seq: 4, event_id: "syn-dup" }]), (error: unknown) => {
    return error instanceof SharedRecordWriteError && error.code === "duplicate";
  });
  const replay = parseIncomingEvent({
    id: "syn-replay",
    seq: 3,
    Consent: "yes",
    name: "Lumen",
    status: "away",
    piece: "Quiet bench",
    time: stamp,
  });
  assert.throws(() => assertAppendOnly([replay], [{ seq: 4, event_id: "syn-dup" }]), (error: unknown) => {
    return error instanceof SharedRecordWriteError && error.code === "replay";
  });
});

test("synthetic consented rows append, stay private when asked, and hide after revoke", async () => {
  const existing = await sql<{ seq: number | string }>(`select coalesce(max(seq), 0) as seq from shared_record_events`);
  const base = Number(existing[0]?.seq ?? 0);
  const id = `syn-${Date.now()}`;
  await writeSharedRecord([
    {
      id: `${id}-yes`,
      seq: base + 1,
      Consent: "yes",
      name: "Lumen",
      status: "building",
      piece: "Stand-in stall",
      time: stamp,
      Kind: "building",
      Event: "private builder note",
      url: "https://example.invalid/secret",
    },
    {
      id: `${id}-no`,
      seq: base + 2,
      Consent: "no",
      name: "Hidden",
      status: "building",
      piece: "Should stay hidden",
      time: stamp,
    },
  ]);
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
      Consent: "yes",
      name: "Lumen",
      status: "paused",
      piece: "Stand-in stall",
      time: stamp,
    }]),
    (error: unknown) => error instanceof SharedRecordWriteError && error.code === "duplicate",
  );
  await writeSharedRecord([{
    id: `${id}-revoke`,
    seq: base + 3,
    Consent: "revoked",
    name: "Lumen",
    status: "away",
    piece: "Stand-in stall",
    time: stamp,
    revokes: `${id}-yes`,
  }]);
  const after = await readPublicSharedRecord();
  assert.equal(after.some((row) => row.name === "Lumen" && row.piece === "Stand-in stall"), false);
  const storedYes = await sql<{ event: string }>(
    `select event from shared_record_events where event_id = $1`,
    [`${id}-yes`],
  );
  assert.equal(storedYes[0]?.event, "private builder note");
});
