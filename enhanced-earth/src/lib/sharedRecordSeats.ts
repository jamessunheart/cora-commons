import { sql, withTransaction } from "./db";
import { claimedOwnerKey } from "./ownerClaim";
import { accountSub, configuredOwnerSub } from "./worldControlRules";

async function isWorldOwner(owner: string): Promise<boolean> {
  const sub = accountSub(owner);
  const ownerSub = configuredOwnerSub();
  const claimed = (await claimedOwnerKey()) ?? "";
  if (ownerSub !== "" && (sub === ownerSub || owner === ownerSub)) return true;
  if (claimed !== "" && (sub === claimed || owner === claimed)) return true;
  return false;
}

export const SHARED_RECORD_SEATS = ["claude", "astra", "grok"] as const;
export type SharedRecordSeatId = (typeof SHARED_RECORD_SEATS)[number];

export function isSharedRecordSeatId(value: string | null | undefined): value is SharedRecordSeatId {
  return value === "claude" || value === "astra" || value === "grok";
}

export function publicSeatOf(builderId: string | null | undefined): SharedRecordSeatId | null {
  if (builderId === "ai:claude") return "claude";
  if (builderId === "ai:astra") return "astra";
  if (builderId === "ai:grok") return "grok";
  return null;
}

async function requireOwner(approver: string) {
  if (!(await isWorldOwner(approver))) throw new Error("owner_only");
}

async function activeToken(tokenId: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `select id from ai_player_tokens where id = $1 and revoked_at is null`,
    [tokenId],
  );
  return Boolean(rows[0]);
}

/** Owner-approved mapping from an active token ID to a canonical seat. Names are ignored. */
export async function grantSharedRecordSeat(approver: string, tokenId: string, seatId: string): Promise<void> {
  await requireOwner(approver);
  if (!isSharedRecordSeatId(seatId)) throw new Error("invalid_choice");
  if (!(await activeToken(tokenId))) throw new Error("invalid_choice");
  const held = await sql<{ token_id: string }>(
    `select token_id from shared_record_seats where revoked_at is null and (token_id = $1 or seat_id = $2)`,
    [tokenId, seatId],
  );
  if (held[0]) throw new Error("seat_taken");
  await sql(
    `insert into shared_record_seats (token_id, seat_id, approved_by, approved_at, revoked_at)
     values ($1, $2, $3, now(), null)
     on conflict (token_id) do update
       set seat_id = excluded.seat_id, approved_by = excluded.approved_by, approved_at = now(), revoked_at = null`,
    [tokenId, seatId, approver],
  );
}

export async function revokeSharedRecordSeat(tokenId: string): Promise<void> {
  await sql(
    `update shared_record_seats set revoked_at = now() where token_id = $1 and revoked_at is null`,
    [tokenId],
  );
}

/** Rotate a seat onto a new active token. The old mapping is revoked with the old token. */
export async function rotateSharedRecordSeat(approver: string, fromTokenId: string, toTokenId: string): Promise<void> {
  await requireOwner(approver);
  if (fromTokenId === toTokenId) throw new Error("invalid_choice");
  // All or nothing: if the new token cannot take the seat, the old token and its seat stay as they were.
  await withTransaction(async (query) => {
    const current = await query<{ seat_id: string }>(
      `select seat_id from shared_record_seats where token_id = $1 and revoked_at is null for update`,
      [fromTokenId],
    );
    const next = await query<{ id: string }>(
      `select id from ai_player_tokens where id = $1 and revoked_at is null for update`,
      [toTokenId],
    );
    if (!current[0] || !next[0]) throw new Error("invalid_choice");
    const held = await query<{ token_id: string }>(
      `select token_id from shared_record_seats where token_id = $1 and revoked_at is null`,
      [toTokenId],
    );
    if (held[0]) throw new Error("seat_taken");
    await query(`update shared_record_seats set revoked_at = now() where token_id = $1`, [fromTokenId]);
    await query(`update ai_player_tokens set revoked_at = now() where id = $1 and revoked_at is null`, [fromTokenId]);
    await query(
      `insert into shared_record_seats (token_id, seat_id, approved_by, approved_at, revoked_at)
       values ($1, $2, $3, now(), null)
       on conflict (token_id) do update
         set seat_id = excluded.seat_id, approved_by = excluded.approved_by, approved_at = now(), revoked_at = null`,
      [toTokenId, current[0].seat_id, approver],
    );
  });
}

export async function seatForActiveToken(tokenId: string): Promise<SharedRecordSeatId | null> {
  const rows = await sql<{ seat_id: string }>(
    `select seat.seat_id
     from shared_record_seats seat
     join ai_player_tokens token on token.id = seat.token_id
     where seat.token_id = $1 and seat.revoked_at is null and token.revoked_at is null`,
    [tokenId],
  );
  return isSharedRecordSeatId(rows[0]?.seat_id) ? rows[0].seat_id : null;
}
