import { randomBytes } from "node:crypto";
import { sql } from "./db";
import { hashIp } from "./guest";
import {
  claimAttemptAllowed,
  claimTokenAllowed,
  hashSecret,
  platformOwnerKey,
  secretsMatch,
} from "./ownerClaimRules";

type OwnerRow = {
  owner_key: string | null;
  claim_hash: string | null;
  retrieval_hash: string | null;
  claimed_at: string | Date | null;
};

const memory = globalThis as unknown as {
  ownerClaimToken?: string;
  ownerRetrievalKey?: string;
};

function newSecret(): string {
  return randomBytes(32).toString("base64url");
}

async function readOwner(): Promise<OwnerRow | null> {
  const rows = await sql<OwnerRow>(
    `select owner_key, claim_hash, retrieval_hash, claimed_at from world_owner where id = 'world'`,
  );
  return rows[0] ?? null;
}

async function logOwner(action: string, actorKey: string | null, detail: string) {
  await sql(
    `insert into world_owner_log (action, actor_key, detail) values ($1, $2, $3)`,
    [action, actorKey, detail],
  );
}

function remember(token: string, retrieval: string) {
  memory.ownerClaimToken = token;
  memory.ownerRetrievalKey = retrieval;
}

async function issueClaim(reason: string) {
  const token = newSecret();
  const retrieval = newSecret();
  await sql(
    `insert into world_owner (id, owner_key, claim_hash, retrieval_hash, claimed_at, updated_at)
     values ('world', null, $1, $2, null, now())
     on conflict (id) do update set
       claim_hash = excluded.claim_hash,
       retrieval_hash = excluded.retrieval_hash,
       updated_at = now()
     where world_owner.owner_key is null`,
    [hashSecret(token), hashSecret(retrieval)],
  );
  const row = await readOwner();
  if (row?.owner_key) return;
  remember(token, retrieval);
  await logOwner("claim-issued", null, reason);
  console.info(`OWNER_CLAIM_PATH=/?claim=${token}`);
  console.info(`OWNER_CLAIM_RETRIEVAL=${retrieval}`);
}

export async function ensureOwnerClaim() {
  const platform = platformOwnerKey();
  const row = await readOwner();
  if (platform && !row?.owner_key) {
    await sql(
      `insert into world_owner (id, owner_key, claim_hash, retrieval_hash, claimed_at, updated_at)
       values ('world', $1, null, null, now(), now())
       on conflict (id) do update set owner_key = excluded.owner_key, claim_hash = null, retrieval_hash = null, claimed_at = now(), updated_at = now()`,
      [platform],
    );
    await logOwner("platform-owner", platform, "Bound the owner from the platform identity.");
    return;
  }
  if (row?.owner_key) return;
  if (row?.claim_hash && memory.ownerClaimToken && secretsMatch(memory.ownerClaimToken, row.claim_hash)) return;
  await issueClaim(row?.claim_hash ? "Rotated an unused claim after a restart." : "Issued the first owner claim.");
}

export async function claimedOwnerKey(): Promise<string | null> {
  await ensureOwnerClaim();
  const row = await readOwner();
  return row?.owner_key ?? null;
}

export async function isClaimedOwner(owner: string | null): Promise<boolean> {
  if (!owner) return false;
  const claimed = await claimedOwnerKey();
  return Boolean(claimed && claimed === owner);
}

async function bumpClaimRate(ipHash: string) {
  const rows = await sql<{ window_start: string | Date; hits: number }>(
    `select window_start, hits from owner_claim_rate where ip_hash = $1`,
    [ipHash],
  );
  const started = rows[0]?.window_start ? new Date(rows[0].window_start).getTime() : null;
  if (started === null || Date.now() - started >= 60 * 60 * 1000) {
    await sql(
      `insert into owner_claim_rate (ip_hash, window_start, hits) values ($1, now(), 1)
       on conflict (ip_hash) do update set window_start = now(), hits = 1`,
      [ipHash],
    );
    return;
  }
  if (!claimAttemptAllowed(rows[0]?.hits ?? 0)) throw new Error("claim_rate");
  await sql(`update owner_claim_rate set hits = hits + 1 where ip_hash = $1`, [ipHash]);
}

export async function claimWorld(owner: string, token: string, ip: string) {
  await ensureOwnerClaim();
  if (!claimTokenAllowed(token)) throw new Error("claim_invalid");
  await bumpClaimRate(await hashIp(ip));
  const row = await readOwner();
  if (row?.owner_key) throw new Error("claim_used");
  if (!secretsMatch(token, row?.claim_hash)) throw new Error("claim_invalid");
  const updated = await sql<{ owner_key: string }>(
    `update world_owner
     set owner_key = $1, claim_hash = null, retrieval_hash = null, claimed_at = now(), updated_at = now()
     where id = 'world' and owner_key is null and claim_hash = $2
     returning owner_key`,
    [owner, hashSecret(token)],
  );
  if (!updated[0]) throw new Error("claim_used");
  memory.ownerClaimToken = undefined;
  memory.ownerRetrievalKey = undefined;
  await logOwner("claimed", owner, "Bound the owner role to this visitor.");
}

export async function transferWorldOwner(owner: string, memberId: string) {
  if (!(await isClaimedOwner(owner))) throw new Error("need_world_owner");
  const rows = await sql<{ owner_key: string }>(
    `select owner_key from player_state where member_id = $1 and avatar_name is not null`,
    [memberId],
  );
  const next = rows[0]?.owner_key;
  if (!next || next === owner) throw new Error("invalid_choice");
  await sql(
    `update world_owner set owner_key = $1, updated_at = now() where id = 'world' and owner_key = $2`,
    [next, owner],
  );
  await logOwner("transferred", owner, "Transferred the owner role.");
}

export async function revokeWorldOwner(owner: string) {
  if (!(await isClaimedOwner(owner))) throw new Error("need_world_owner");
  await sql(
    `update world_owner set owner_key = null, claimed_at = null, updated_at = now() where id = 'world' and owner_key = $1`,
    [owner],
  );
  await logOwner("revoked", owner, "Revoked the owner role.");
  memory.ownerClaimToken = undefined;
  memory.ownerRetrievalKey = undefined;
  await issueClaim("Issued a new claim after the owner role was revoked.");
}

export async function upgradeOwnerKey(fromKey: string, toKey: string) {
  await sql(
    `update world_owner set owner_key = $2, updated_at = now() where id = 'world' and owner_key = $1`,
    [fromKey, toKey],
  );
}

export async function retrievalClaimUrl(request: Request, retrieval: string): Promise<string | null> {
  await ensureOwnerClaim();
  const row = await readOwner();
  if (row?.owner_key || !memory.ownerClaimToken || !secretsMatch(retrieval, row?.retrieval_hash)) return null;
  if (!secretsMatch(memory.ownerRetrievalKey ?? "", row?.retrieval_hash)) return null;
  const url = new URL(request.url);
  return `${url.origin}/?claim=${memory.ownerClaimToken}`;
}
