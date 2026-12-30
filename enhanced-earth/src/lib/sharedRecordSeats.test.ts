import assert from "node:assert/strict";
import test from "node:test";
import { agreeCharter } from "./world.ts";
import { issueAiToken, revokeAiToken } from "./aiPlayers.ts";
import { sql } from "./db.ts";
import {
  grantSharedRecordSeat,
  rotateSharedRecordSeat,
  seatForActiveToken,
} from "./sharedRecordSeats.ts";
import { builderCards } from "./builderCard.ts";

const owner = "user:dev";

async function member(id: string) {
  const key = `guest:${id}-${Date.now()}`;
  await agreeCharter(key);
  return key;
}

async function clearOwnerTokens() {
  await agreeCharter(owner);
  const rows = await sql<{ id: string }>(
    `select id from ai_player_tokens where issued_by = $1 and revoked_at is null`,
    [owner],
  );
  for (const row of rows) await revokeAiToken(owner, row.id);
}

test("two ordinary users cannot create or replace a seat with the same or prefix-colliding name", async () => {
  const first = await member("seat-a");
  const second = await member("seat-b");
  const one = await issueAiToken(first, "Claude");
  const two = await issueAiToken(second, "Claude Bot");
  await assert.rejects(() => grantSharedRecordSeat(first, one.id, "claude"), /owner_only/);
  await assert.rejects(() => grantSharedRecordSeat(second, two.id, "claude"), /owner_only/);
  assert.equal(await seatForActiveToken(one.id), null);
  assert.equal(await seatForActiveToken(two.id), null);
});

test("two owner-issued tokens with the same name cannot both hold one seat", async () => {
  await clearOwnerTokens();
  const first = await issueAiToken(owner, "Claude");
  const second = await issueAiToken(owner, "Claude");
  await grantSharedRecordSeat(owner, first.id, "claude");
  await assert.rejects(() => grantSharedRecordSeat(owner, second.id, "claude"), /seat_taken/);
  assert.equal(await seatForActiveToken(first.id), "claude");
  assert.equal(await seatForActiveToken(second.id), null);
  await revokeAiToken(owner, first.id);
  await revokeAiToken(owner, second.id);
});

test("revoke and rotate remove the seat", async () => {
  await clearOwnerTokens();
  const original = await issueAiToken(owner, "Astra helper");
  const next = await issueAiToken(owner, "Astra helper");
  await grantSharedRecordSeat(owner, original.id, "astra");
  assert.equal(await seatForActiveToken(original.id), "astra");
  await revokeAiToken(owner, original.id);
  assert.equal(await seatForActiveToken(original.id), null);
  await grantSharedRecordSeat(owner, next.id, "astra");
  const replacement = await issueAiToken(owner, "Astra helper");
  await rotateSharedRecordSeat(owner, next.id, replacement.id);
  assert.equal(await seatForActiveToken(next.id), null);
  assert.equal(await seatForActiveToken(replacement.id), "astra");
  await revokeAiToken(owner, replacement.id);
  assert.equal(await seatForActiveToken(replacement.id), null);
});

test("a guest AI named Claude has no seat", async () => {
  const guest = await member("seat-guest");
  const token = await issueAiToken(guest, "Claude");
  assert.equal(await seatForActiveToken(token.id), null);
  const card = builderCards([{ name: "Claude", seat: null, status: "building", piece: "Guest work", time: new Date().toISOString() }]).get("koh-phangan/builders/claude");
  assert.equal(card?.state, "quiet");
});

test("lookalike-alphabet names cannot get a seat", async () => {
  const guest = await member("seat-lookalike");
  const token = await issueAiToken(guest, "Сlaude");
  await assert.rejects(() => grantSharedRecordSeat(guest, token.id, "claude"), /owner_only/);
  assert.equal(await seatForActiveToken(token.id), null);
  const rows = await sql<{ agent_name: string }>(`select agent_name from ai_player_tokens where id = $1`, [token.id]);
  assert.equal(rows[0]?.agent_name, "Сlaude");
});
