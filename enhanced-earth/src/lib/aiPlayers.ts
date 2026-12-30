import { createHash, randomBytes, randomUUID } from "node:crypto";
import { sql } from "./db";
import { cleanShortText, nextRateWindow } from "./simulation";

export type AiTokenView = {
  id: string;
  agentName: string;
  createdAt: string;
  revoked: boolean;
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function issueAiToken(stewardOwner: string, agentName: string): Promise<{ token: string; id: string; agentName: string }> {
  const name = cleanShortText(agentName, 2, 40);
  if (!name) throw new Error("invalid_choice");
  const steward = await sql<{ player_kind: string; agreed_at: string | Date | null }>(
    `select player_kind, agreed_at from player_state where owner_key = $1`,
    [stewardOwner],
  );
  if (!steward[0]?.agreed_at || steward[0].player_kind === "ai") throw new Error("need_agreement");
  const active = await sql<{ n: number | string }>(
    `select count(*)::int as n from ai_player_tokens where issued_by = $1 and revoked_at is null`,
    [stewardOwner],
  );
  const { tokenIssueAllowed } = await import("./reviewRules");
  if (!tokenIssueAllowed(Number(active[0]?.n ?? 0))) throw new Error("token_cap");
  const id = `tok_${randomUUID()}`;
  const token = `ow_${randomBytes(24).toString("base64url")}`;
  const ownerKey = `ai:${id}`;
  await sql(
    `insert into ai_player_tokens (id, token_hash, agent_name, issued_by, owner_key)
     values ($1, $2, $3, $4, $5)`,
    [id, hashToken(token), name, stewardOwner, ownerKey],
  );
  await sql(
    `insert into player_state (owner_key, player_kind) values ($1, 'ai')
     on conflict (owner_key) do update set player_kind = 'ai'`,
    [ownerKey],
  );
  return { token, id, agentName: name };
}

export async function listAiTokens(stewardOwner: string): Promise<AiTokenView[]> {
  const rows = await sql<{ id: string; agent_name: string; created_at: string | Date; revoked_at: string | Date | null }>(
    `select id, agent_name, created_at, revoked_at from ai_player_tokens where issued_by = $1 order by created_at desc`,
    [stewardOwner],
  );
  return rows.map((row) => ({
    id: row.id,
    agentName: row.agent_name,
    createdAt: new Date(row.created_at).toISOString(),
    revoked: Boolean(row.revoked_at),
  }));
}

export async function revokeAiToken(stewardOwner: string, tokenId: string) {
  const rows = await sql<{ id: string }>(
    `update ai_player_tokens set revoked_at = now()
     where id = $1 and issued_by = $2 and revoked_at is null
     returning id`,
    [tokenId, stewardOwner],
  );
  if (!rows[0]) throw new Error("invalid_choice");
  const { revokeSharedRecordSeat } = await import("./sharedRecordSeats");
  await revokeSharedRecordSeat(tokenId);
}

export async function listAiActions(stewardOwner: string): Promise<{ action: string; detail: string; createdAt: string }[]> {
  const rows = await sql<{ action: string; detail: string; created_at: string | Date }>(
    `select log.action, log.detail, log.created_at
     from ai_action_log log
     join ai_player_tokens token on token.id = log.token_id
     where token.issued_by = $1
     order by log.created_at desc
     limit 12`,
    [stewardOwner],
  );
  return rows.map((row) => ({
    action: row.action,
    detail: row.detail,
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function requireAiPlayer(request: Request, action: string): Promise<{ owner: string; tokenId: string } | Response> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token || token.length > 120) {
    return Response.json({ error: "Send the AI player token as a Bearer token." }, { status: 401, headers: { "cache-control": "no-store" } });
  }
  const rows = await sql<{ id: string; owner_key: string; issued_by: string; revoked_at: string | Date | null }>(
    `select id, owner_key, issued_by, revoked_at from ai_player_tokens where token_hash = $1`,
    [hashToken(token)],
  );
  const found = rows[0];
  if (!found || found.revoked_at) {
    return Response.json({ error: "That AI player token is not active." }, { status: 401, headers: { "cache-control": "no-store" } });
  }

  const windows = await sql<{ window_start: string | Date; hits: number }>(
    `select window_start, hits from ai_issuer_rate where issued_by = $1`,
    [found.issued_by],
  );
  const current = windows[0];
  const next = nextRateWindow(
    Date.now(),
    current ? new Date(current.window_start).getTime() : null,
    current?.hits ?? 0,
  );
  await sql(
    `insert into ai_issuer_rate (issued_by, window_start, hits)
     values ($1, $2, $3)
     on conflict (issued_by) do update set window_start = excluded.window_start, hits = excluded.hits`,
    [found.issued_by, new Date(next.windowStart).toISOString(), next.hits],
  );
  await sql(
    `insert into ai_action_log (token_id, owner_key, action, detail) values ($1, $2, $3, $4)`,
    [found.id, found.owner_key, action, next.allowed ? "accepted" : "rate limited"],
  );
  await sql(`update ai_player_tokens set last_used_at = now() where id = $1`, [found.id]);
  if (!next.allowed) {
    return Response.json({ error: "This AI player is sending too many requests. Wait a minute." }, { status: 429, headers: { "cache-control": "no-store" } });
  }
  return { owner: found.owner_key, tokenId: found.id };
}

export async function markPlayerAi(owner: string) {
  await sql(`update player_state set player_kind = 'ai', updated_at = now() where owner_key = $1`, [owner]);
}
