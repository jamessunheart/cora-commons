import { constants, createCipheriv, createDecipheriv, createHash, publicEncrypt, randomBytes } from "node:crypto";
import { CLAIM_RETRIEVAL_PUBLIC_KEY } from "./claimPublicKey";
import { sql } from "./db";
import { hashIp } from "./guest";
import {
  OWNER_CLAIM_TTL_MS,
  claimAttemptAllowed,
  claimLink,
  claimOrigin,
  claimRetrievalAllowed,
  claimStillOpen,
  claimTokenAllowed,
  hashSecret,
  platformOwnerKey,
  secretsMatch,
} from "./ownerClaimRules";

type OwnerRow = {
  owner_key: string | null;
  claim_hash: string | null;
  retrieval_hash: string | null;
  claim_expires_at: string | Date | null;
  claim_cipher: string | null;
  retrieval_cipher: string | null;
  claimed_at: string | Date | null;
};

async function readOwner(): Promise<OwnerRow | null> {
  const rows = await sql<OwnerRow>(
    `select owner_key, claim_hash, retrieval_hash, claim_expires_at, claim_cipher, retrieval_cipher, claimed_at from world_owner where id = 'world'`,
  );
  return rows[0] ?? null;
}

async function logOwner(action: string, actorKey: string | null, detail: string) {
  await sql(
    `insert into world_owner_log (action, actor_key, detail) values ($1, $2, $3)`,
    [action, actorKey, detail],
  );
}

function newSecret(): string {
  return randomBytes(32).toString("base64url");
}

async function cipherKey(): Promise<Buffer> {
  const rows = await sql<{ secret: string }>(`select secret from guest_secret where id = 'world'`);
  if (rows[0]?.secret) return createHash("sha256").update(rows[0].secret).digest();
  const created = randomBytes(32).toString("hex");
  await sql(`insert into guest_secret (id, secret) values ('world', $1) on conflict (id) do nothing`, [created]);
  const again = await sql<{ secret: string }>(`select secret from guest_secret where id = 'world'`);
  const secret = again[0]?.secret ?? created;
  return createHash("sha256").update(secret).digest();
}

async function seal(token: string): Promise<string> {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", await cipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return `${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${encrypted.toString("base64url")}`;
}

async function openSeal(payload: string | null): Promise<string | null> {
  if (!payload) return null;
  const [ivText, tagText, dataText] = payload.split(".");
  if (!ivText || !tagText || !dataText) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", await cipherKey(), Buffer.from(ivText, "base64url"));
    decipher.setAuthTag(Buffer.from(tagText, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(dataText, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

async function issueClaim(reason: string) {
  const token = newSecret();
  const retrieval = newSecret();
  const expires = new Date(Date.now() + OWNER_CLAIM_TTL_MS).toISOString();
  await sql(
    `insert into world_owner (id, owner_key, claim_hash, retrieval_hash, claim_expires_at, claim_cipher, retrieval_cipher, claimed_at, updated_at)
     values ('world', null, $1, $2, $3, $4, $5, null, now())
     on conflict (id) do update set
       claim_hash = excluded.claim_hash,
       retrieval_hash = excluded.retrieval_hash,
       claim_expires_at = excluded.claim_expires_at,
       claim_cipher = excluded.claim_cipher,
       retrieval_cipher = excluded.retrieval_cipher,
       updated_at = now()
     where world_owner.owner_key is null`,
    [hashSecret(token), hashSecret(retrieval), expires, await seal(token), await seal(retrieval)],
  );
  const row = await readOwner();
  if (row?.owner_key) return;
  await logOwner("claim-issued", null, reason);
}

export async function ensureOwnerClaim() {
  const platform = platformOwnerKey();
  const row = await readOwner();
  if (platform && !row?.owner_key) {
    await sql(
      `insert into world_owner (id, owner_key, claim_hash, retrieval_hash, claim_expires_at, claim_cipher, retrieval_cipher, claimed_at, updated_at)
       values ('world', $1, null, null, null, null, null, now(), now())
       on conflict (id) do update set owner_key = excluded.owner_key, claim_hash = null, retrieval_hash = null, claim_expires_at = null, claim_cipher = null, retrieval_cipher = null, claimed_at = now(), updated_at = now()`,
      [platform],
    );
    await logOwner("platform-owner", platform, "Bound the owner from the platform identity.");
    return;
  }
  if (row?.owner_key) return;
  if (
    claimStillOpen({ ownerKey: row?.owner_key ?? null, expiresAt: row?.claim_expires_at ?? null }) &&
    row?.claim_cipher &&
    row.claim_hash &&
    row.retrieval_cipher
  ) {
    return;
  }
  await issueClaim(row?.claim_hash ? "Replaced an expired or unreadable owner claim." : "Issued the first owner claim.");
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

async function bumpRate(table: "owner_claim_rate" | "owner_claim_retrieval_rate", ipHash: string, allowed: (hits: number) => boolean) {
  const rows = await sql<{ window_start: string | Date; hits: number }>(
    `select window_start, hits from ${table} where ip_hash = $1`,
    [ipHash],
  );
  const started = rows[0]?.window_start ? new Date(rows[0].window_start).getTime() : null;
  if (started === null || Date.now() - started >= 60 * 60 * 1000) {
    await sql(
      `insert into ${table} (ip_hash, window_start, hits) values ($1, now(), 1)
       on conflict (ip_hash) do update set window_start = now(), hits = 1`,
      [ipHash],
    );
    return;
  }
  if (!allowed(rows[0]?.hits ?? 0)) throw new Error(table === "owner_claim_rate" ? "claim_rate" : "claim_retrieval_rate");
  await sql(`update ${table} set hits = hits + 1 where ip_hash = $1`, [ipHash]);
}

export async function claimWorld(owner: string, token: string, ip: string) {
  if (!claimTokenAllowed(token)) throw new Error("claim_invalid");
  await bumpRate("owner_claim_rate", await hashIp(ip), claimAttemptAllowed);
  const before = await readOwner();
  if (before?.owner_key) throw new Error("claim_used");
  if (
    before?.claim_hash &&
    !claimStillOpen({ ownerKey: before.owner_key, expiresAt: before.claim_expires_at }) &&
    secretsMatch(token, before.claim_hash)
  ) {
    await logOwner("claim-rejected", owner, "Rejected an expired owner claim.");
    await ensureOwnerClaim();
    throw new Error("claim_expired");
  }
  await ensureOwnerClaim();
  const row = await readOwner();
  if (row?.owner_key) throw new Error("claim_used");
  if (!claimStillOpen({ ownerKey: row?.owner_key ?? null, expiresAt: row?.claim_expires_at ?? null })) {
    await logOwner("claim-rejected", owner, "Rejected an expired owner claim.");
    throw new Error("claim_expired");
  }
  if (!secretsMatch(token, row?.claim_hash)) {
    await logOwner("claim-rejected", owner, "Rejected an owner claim that did not match.");
    throw new Error("claim_invalid");
  }
  const updated = await sql<{ owner_key: string }>(
    `update world_owner
     set owner_key = $1, claim_hash = null, retrieval_hash = null, claim_expires_at = null, claim_cipher = null, retrieval_cipher = null, claimed_at = now(), updated_at = now()
     where id = 'world' and owner_key is null and claim_hash = $2 and claim_expires_at > now()
     returning owner_key`,
    [owner, hashSecret(token)],
  );
  if (!updated[0]) throw new Error("claim_used");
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
  await issueClaim("Issued a new claim after the owner role was revoked.");
}

export async function upgradeOwnerKey(fromKey: string, toKey: string) {
  await sql(
    `update world_owner set owner_key = $2, updated_at = now() where id = 'world' and owner_key = $1`,
    [fromKey, toKey],
  );
}

export async function retrievalClaimUrl(request: Request, retrieval: string, ip: string): Promise<string | null> {
  await bumpRate("owner_claim_retrieval_rate", await hashIp(ip), claimRetrievalAllowed);
  await ensureOwnerClaim();
  const row = await readOwner();
  if (!claimStillOpen({ ownerKey: row?.owner_key ?? null, expiresAt: row?.claim_expires_at ?? null })) return null;
  if (!secretsMatch(retrieval, row?.retrieval_hash)) return null;
  const token = await openSeal(row?.claim_cipher ?? null);
  if (!token || !secretsMatch(token, row?.claim_hash)) return null;
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  return claimLink(claimOrigin(request.url, published), token);
}

function sealClaimUrl(claimUrl: string): string {
  return publicEncrypt(
    { key: CLAIM_RETRIEVAL_PUBLIC_KEY, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    Buffer.from(claimUrl, "utf8"),
  ).toString("base64url");
}

export async function sealedClaimPayload(request: Request, ip: string): Promise<string | null> {
  await bumpRate("owner_claim_retrieval_rate", await hashIp(ip), claimRetrievalAllowed);
  await ensureOwnerClaim();
  const row = await readOwner();
  if (!claimStillOpen({ ownerKey: row?.owner_key ?? null, expiresAt: row?.claim_expires_at ?? null })) return null;
  const token = await openSeal(row?.claim_cipher ?? null);
  if (!token || !secretsMatch(token, row?.claim_hash)) return null;
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  return sealClaimUrl(claimLink(claimOrigin(request.url, published), token));
}
