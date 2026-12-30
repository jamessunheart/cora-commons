import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { getIdentity } from "../../cursor/identity.js";
import { ownerKey } from "./player";
import { sql } from "./db";
import {
  GUEST_COOKIE,
  guestIdFromKey,
  guestIssueAllowed,
  guestKey,
  guestNetworkAllowed,
  isGuestKey,
  readCookie,
} from "./guestRules";
import { awardFoundingFive } from "./firstPath";
import { guestActionAllowed } from "./guestRules";

const CLAIM_TABLES: { table: string; column: string }[] = [
  { table: "player_history", column: "owner_key" },
  { table: "mentor_checks", column: "mentee_key" },
  { table: "member_mentors", column: "owner_key" },
  { table: "ai_tasks", column: "owner_key" },
  { table: "visions", column: "owner_key" },
  { table: "vision_supports", column: "owner_key" },
  { table: "operator_log", column: "owner_key" },
  { table: "operator_nodes", column: "owner_key" },
  { table: "operator_notes", column: "owner_key" },
  { table: "host_joins", column: "owner_key" },
  { table: "parcel_shares", column: "owner_key" },
  { table: "joy_moments", column: "owner_key" },
  { table: "joy_joins", column: "owner_key" },
  { table: "mechanic_supports", column: "owner_key" },
  { table: "mechanic_proposals", column: "owner_key" },
  { table: "mechanic_play", column: "owner_key" },
  { table: "shared_mechanic", column: "owner_key" },
  { table: "hall_of_builders", column: "owner_key" },
  { table: "legend_principle_invites", column: "owner_key" },
  { table: "legend_resonance", column: "owner_key" },
  { table: "legend_spreads", column: "inviter_key" },
  { table: "build_invites", column: "inviter_key" },
  { table: "build_invite_joins", column: "joiner_key" },
  { table: "build_offers", column: "owner_key" },
  { table: "legacy_covenants", column: "owner_key" },
  { table: "legend_asks", column: "owner_key" },
  { table: "legend_decision_scopes", column: "owner_key" },
  { table: "legend_decisions", column: "owner_key" },
  { table: "builder_talk", column: "owner_key" },
  { table: "builder_talk_rate", column: "owner_key" },
  { table: "wayfinder_guides", column: "owner_key" },
  { table: "state_action_rate", column: "actor_key" },
  { table: "guest_issues", column: "guest_key" },
  { table: "adoptions", column: "human_owner" },
  { table: "adoptions", column: "ai_owner" },
];

async function secret(): Promise<string> {
  const existing = await sql<{ secret: string }>(`select secret from guest_secret where id = 'world'`);
  if (existing[0]?.secret) return existing[0].secret;
  const created = randomBytes(32).toString("hex");
  await sql(
    `insert into guest_secret (id, secret) values ('world', $1) on conflict (id) do nothing`,
    [created],
  );
  const again = await sql<{ secret: string }>(`select secret from guest_secret where id = 'world'`);
  return again[0]?.secret ?? created;
}

function sign(id: string, key: string): string {
  return createHmac("sha256", key).update(id).digest("hex");
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "local";
}

export async function hashIp(ip: string): Promise<string> {
  return createHmac("sha256", await secret()).update(ip).digest("hex");
}

export async function readGuestOwner(request: Request): Promise<string | null> {
  const raw = readCookie(request.headers.get("cookie"), GUEST_COOKIE);
  if (!raw) return null;
  const dot = raw.lastIndexOf(".");
  if (dot < 1) return null;
  const id = raw.slice(0, dot);
  const given = raw.slice(dot + 1);
  if (!guestIdFromKey(guestKey(id))) return null;
  const expected = sign(id, await secret());
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const rows = await sql<{ owner_key: string }>(
    `select owner_key from player_state where owner_key = $1 and guest = true`,
    [guestKey(id)],
  );
  return rows[0]?.owner_key ?? null;
}

export function guestCookie(value: string, clear = false): string {
  const secure = (process.env.CURSOR_APP_ID ?? "").trim() !== "" ? "; Secure" : "";
  if (clear) return `${GUEST_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
  return `${GUEST_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure}`;
}

export async function issueGuest(request: Request): Promise<{ owner: string; cookie: string }> {
  const existing = await readGuestOwner(request);
  if (existing) {
    const id = guestIdFromKey(existing);
    if (!id) throw new Error("invalid_choice");
    return { owner: existing, cookie: guestCookie(`${id}.${sign(id, await secret())}`) };
  }
  if (await joinsPaused()) throw new Error("joins_paused");
  const ipHash = await hashIp(clientIp(request));
  const recent = await sql<{ n: number | string }>(
    `select count(*)::int as n from guest_issues
     where ip_hash = $1 and created_at > now() - interval '1 hour'`,
    [ipHash],
  );
  if (!guestIssueAllowed(Number(recent[0]?.n ?? 0))) throw new Error("guest_ip");
  const id = randomUUID();
  const owner = guestKey(id);
  await sql(
    `insert into player_state (owner_key, guest) values ($1, true)
     on conflict (owner_key) do nothing`,
    [owner],
  );
  await sql(`insert into guest_issues (ip_hash, guest_key) values ($1, $2)`, [ipHash, owner]);
  return { owner, cookie: guestCookie(`${id}.${sign(id, await secret())}`) };
}

export async function assertGuestRate(owner: string, ipHash: string) {
  await bumpRate(owner);
  await bumpRate(`ip:${ipHash}`);
}

async function bumpRate(actor: string) {
  const rows = await sql<{ window_start: string | Date; hits: number }>(
    `select window_start, hits from state_action_rate where actor_key = $1`,
    [actor],
  );
  const now = Date.now();
  const started = rows[0]?.window_start ? new Date(rows[0].window_start).getTime() : null;
  if (started === null || now - started >= 60_000) {
    await sql(
      `insert into state_action_rate (actor_key, window_start, hits) values ($1, now(), 1)
       on conflict (actor_key) do update set window_start = now(), hits = 1`,
      [actor],
    );
    return;
  }
  const hits = rows[0]?.hits ?? 0;
  const allowed = actor.startsWith("ip:") ? guestNetworkAllowed(hits) : guestActionAllowed(hits);
  if (!allowed) throw new Error("state_rate");
  await sql(`update state_action_rate set hits = hits + 1 where actor_key = $1`, [actor]);
}

export async function resolvePlayer(request: Request, createGuest: boolean): Promise<{
  owner: string | null;
  kind: string;
  cookie?: string;
  clearCookie?: boolean;
}> {
  const identity = await getIdentity(request);
  const signedIn = identity.verified && (identity.kind === "person" || identity.kind === "key");
  const guestOwner = await readGuestOwner(request);
  if (signedIn && identity.verified) {
    const account = ownerKey(identity.stage, identity.sub);
    await claimGuest(account, guestOwner);
    return { owner: account, kind: identity.kind, clearCookie: Boolean(guestOwner) };
  }
  if (guestOwner) {
    const id = guestIdFromKey(guestOwner);
    if (id) return { owner: guestOwner, kind: "guest", cookie: guestCookie(`${id}.${sign(id, await secret())}`) };
  }
  if (!createGuest) return { owner: null, kind: "none" };
  const issued = await issueGuest(request);
  return { owner: issued.owner, kind: "guest", cookie: issued.cookie };
}

export async function joinsPaused(): Promise<boolean> {
  const rows = await sql<{ pause_new_joins: boolean }>(
    `select pause_new_joins from world_heartbeat where id = 'world'`,
  );
  return Boolean(rows[0]?.pause_new_joins);
}

export async function assertJoinsOpen(owner: string) {
  if (!(await joinsPaused())) return;
  const rows = await sql<{ agreed_at: string | Date | null }>(
    `select agreed_at from player_state where owner_key = $1`,
    [owner],
  );
  if (!rows[0]?.agreed_at) throw new Error("joins_paused");
}

export async function claimGuest(account: string, guestOwner: string | null): Promise<boolean> {
  if (!guestOwner || !isGuestKey(guestOwner) || guestOwner === account) return false;
  const accountRow = await sql<{ avatar_name: string | null; legend_name: string | null }>(
    `select avatar_name, legend_name from player_state where owner_key = $1`,
    [account],
  );
  if (accountRow[0]?.avatar_name || accountRow[0]?.legend_name) return false;
  const guestRow = await sql<{ owner_key: string }>(
    `select owner_key from player_state where owner_key = $1 and guest = true`,
    [guestOwner],
  );
  if (!guestRow[0]) return false;
  if (accountRow[0]) {
    await sql(`delete from player_state where owner_key = $1 and avatar_name is null and legend_name is null`, [account]);
  }
  await sql(`update player_state set owner_key = $2, guest = false, claimed_at = now(), updated_at = now() where owner_key = $1`, [
    guestOwner,
    account,
  ]);
  for (const item of CLAIM_TABLES) {
    try {
      await sql(`update ${item.table} set ${item.column} = $2 where ${item.column} = $1`, [guestOwner, account]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (!/does not exist|undefined_table/i.test(message)) throw error;
    }
  }
  const { upgradeOwnerKey } = await import("./ownerClaim");
  await upgradeOwnerKey(guestOwner, account);
  await awardFoundingFive(account);
  return true;
}

export async function setJoinsPaused(owner: string, kind: string, paused: boolean) {
  const { assertCanControlWorld, assertControlRate, logWorldControl } = await import("./worldControls");
  await assertCanControlWorld(owner, kind);
  const was = await joinsPaused();
  if (was === paused) return;
  await assertControlRate(owner, "pause-joins");
  await sql(`update world_heartbeat set pause_new_joins = $1 where id = 'world'`, [paused]);
  await logWorldControl(owner, "pause-joins", was ? "paused" : "open", paused ? "paused" : "open");
}

export async function setLegendHidden(owner: string, kind: string, memberId: string, hidden: boolean) {
  const { assertCanControlWorld, assertControlRate, logWorldControl } = await import("./worldControls");
  await assertCanControlWorld(owner, kind);
  const rows = await sql<{ owner_key: string; hidden: boolean; avatar_name: string | null }>(
    `select owner_key, hidden, avatar_name from player_state where member_id = $1`,
    [memberId],
  );
  if (!rows[0]?.avatar_name) throw new Error("invalid_choice");
  if (rows[0].hidden === hidden) return;
  await assertControlRate(owner, "hide-legend");
  await sql(`update player_state set hidden = $2, updated_at = now() where owner_key = $1`, [rows[0].owner_key, hidden]);
  await logWorldControl(owner, "hide-legend", rows[0].hidden ? "hidden" : "shown", hidden ? "hidden" : "shown");
}

export async function listModerationLegends() {
  const rows = await sql<{ member_id: string; avatar_name: string; guest: boolean; hidden: boolean }>(
    `select member_id, avatar_name, guest, hidden from player_state
     where avatar_name is not null and member_id is not null
     order by updated_at desc
     limit 12`,
  );
  return rows.map((row) => ({
    id: row.member_id,
    name: row.avatar_name,
    guest: row.guest,
    hidden: row.hidden,
  }));
}
