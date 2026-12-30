import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { buildInviteReceipt, cleanBuildInvite, publicInviteView, type BuildInviteReceipt } from "./buildInvite";
import { publicText } from "./buildersLiveRules";

function makeCode() {
  return `b${randomUUID().replace(/-/g, "").slice(0, 10)}`;
}

export async function createBuildInvite(owner: string, displayName: string) {
  const name = publicText(displayName).slice(0, 40) || "A builder";
  const existing = await sql<{ code: string; display_name: string }>(
    `select code, display_name from build_invites where inviter_key = $1 order by created_at desc limit 1`,
    [owner],
  );
  if (existing[0]) return { code: existing[0].code, inviterName: existing[0].display_name };
  const code = makeCode();
  await sql(`insert into build_invites (code, inviter_key, display_name) values ($1, $2, $3)`, [code, owner, name]);
  return { code, inviterName: name };
}

export async function lookupBuildInvite(code: string | null) {
  if (!code) return publicInviteView(null, null);
  const rows = await sql<{ code: string; display_name: string }>(
    `select code, display_name from build_invites where code = $1`,
    [code],
  );
  if (rows[0]) return publicInviteView(rows[0].code, rows[0].display_name);
  const spread = await sql<{ referral_code: string; inviter_name: string }>(
    `select referral_code, inviter_name from legend_spreads where referral_code = $1`,
    [code],
  );
  if (spread[0]) return publicInviteView(spread[0].referral_code, spread[0].inviter_name);
  return publicInviteView(code, null);
}

export async function joinBuildInvite(owner: string, rawCode: string): Promise<BuildInviteReceipt | null> {
  const code = cleanBuildInvite(rawCode) ?? rawCode.trim().toLowerCase();
  const invite = await lookupBuildInvite(code);
  if (!invite.inviterName || !invite.code) return null;
  const owned = await sql<{ inviter_key: string; display_name: string }>(
    `select inviter_key, display_name from build_invites where code = $1`,
    [invite.code],
  );
  if (!owned[0] || owned[0].inviter_key === owner) return null;
  await sql(
    `insert into build_invite_joins (id, code, joiner_key)
     values ($1, $2, $3)
     on conflict (code, joiner_key) do nothing`,
    [`join-${randomUUID()}`, invite.code, owner],
  );
  const row = await sql<{ joined_at: string }>(
    `select joined_at from build_invite_joins where code = $1 and joiner_key = $2`,
    [invite.code, owner],
  );
  return buildInviteReceipt(invite.code, invite.inviterName, row[0]?.joined_at ?? new Date().toISOString());
}

export async function countBuildInviteJoins(owner: string) {
  const rows = await sql<{ n: string }>(
    `select count(*)::text as n
     from build_invite_joins j
     join build_invites i on i.code = j.code
     where i.inviter_key = $1`,
    [owner],
  );
  return Number(rows[0]?.n ?? 0);
}
