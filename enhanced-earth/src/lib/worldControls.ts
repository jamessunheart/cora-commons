import { sql } from "./db";
import {
  accountSub,
  configuredOwnerSub,
  controlRateDecision,
  mayChangeWorldControls,
  PUBLIC_WORLD_MINUTE_LIMIT,
  STATE_MINUTE_LIMIT,
} from "./worldControlRules";

export {
  accountSub,
  configuredOwnerSub,
  controlRateDecision,
  mayChangeWorldControls,
} from "./worldControlRules";

export async function canControlWorld(owner: string | null): Promise<boolean> {
  if (!owner) return false;
  const sub = accountSub(owner);
  const ownerSub = configuredOwnerSub();
  const claimed = await claimedOwnerSub();
  if (ownerSub !== "" && (sub === ownerSub || owner === ownerSub)) return true;
  if (claimed !== "" && (sub === claimed || owner === claimed)) return true;
  const rows = await sql<{ membership_level: string }>(
    `select membership_level from player_state where owner_key = $1`,
    [owner],
  );
  return rows[0]?.membership_level === "steward";
}

async function claimedOwnerSub(): Promise<string> {
  const { claimedOwnerKey } = await import("./ownerClaim");
  return (await claimedOwnerKey()) ?? "";
}

export async function assertCanControlWorld(owner: string, kind: string) {
  const rows = await sql<{ membership_level: string }>(
    `select membership_level from player_state where owner_key = $1`,
    [owner],
  );
  const localOwner = configuredOwnerSub();
  const claimed = await claimedOwnerSub();
  const ownerSub = (localOwner !== "" && (owner === localOwner || accountSub(owner) === localOwner))
    ? localOwner
    : claimed;
  const allowed = mayChangeWorldControls({
    kind,
    sub: owner === ownerSub ? ownerSub : accountSub(owner),
    membershipLevel: rows[0]?.membership_level ?? null,
    ownerSub,
  });
  if (!allowed) throw new Error("need_world_control");
}

export async function assertControlRate(owner: string, control: string) {
  const recent = await sql<{ created_at: string | Date }>(
    `select created_at from world_control_log
     where actor_key = $1 and control = $2
     order by created_at desc limit 1`,
    [owner, control],
  );
  const today = await sql<{ n: string }>(
    `select count(*)::text as n from world_control_log
     where actor_key = $1 and created_at >= date_trunc('day', now())`,
    [owner],
  );
  const lastAt = recent[0]?.created_at ? new Date(recent[0].created_at).getTime() : null;
  const decision = controlRateDecision({
    now: Date.now(),
    lastAt,
    changesToday: Number(today[0]?.n ?? 0),
  });
  if (!decision.allowed && decision.reason === "day") throw new Error("control_day");
  if (!decision.allowed) throw new Error("control_minute");
}

export async function actorLabel(owner: string): Promise<string> {
  const rows = await sql<{ avatar_name: string | null; legend_name: string | null }>(
    `select avatar_name, legend_name from player_state where owner_key = $1`,
    [owner],
  );
  const name = rows[0]?.avatar_name || rows[0]?.legend_name;
  if (name) return name;
  const localOwner = configuredOwnerSub();
  const claimed = await claimedOwnerSub();
  if (localOwner !== "" && (owner === localOwner || accountSub(owner) === localOwner)) return "App owner";
  return claimed !== "" && (owner === claimed || accountSub(owner) === claimed) ? "App owner" : "A Steward";
}

export async function logWorldControl(owner: string, control: string, oldValue: string, newValue: string) {
  await sql(
    `insert into world_control_log (actor_key, actor_label, control, old_value, new_value)
     values ($1, $2, $3, $4, $5)`,
    [owner, await actorLabel(owner), control, oldValue, newValue],
  );
}

export async function listWorldControls(owner: string | null) {
  if (!owner || !(await canControlWorld(owner))) return [];
  const rows = await sql<{
    id: number | string;
    actor_label: string;
    control: string;
    old_value: string;
    new_value: string;
    reverted: boolean;
    created_at: string | Date;
  }>(
    `select id, actor_label, control, old_value, new_value, reverted, created_at
     from world_control_log
     order by created_at desc
     limit 12`,
  );
  return rows.map((row) => ({
    id: Number(row.id),
    actorLabel: row.actor_label,
    control: row.control,
    oldValue: row.old_value,
    newValue: row.new_value,
    reverted: row.reverted,
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function revertWorldControl(owner: string, kind: string, logId: number) {
  await assertCanControlWorld(owner, kind);
  await assertControlRate(owner, "control-revert");
  const rows = await sql<{
    id: number | string;
    control: string;
    old_value: string;
    new_value: string;
    reverted: boolean;
  }>(
    `select id, control, old_value, new_value, reverted from world_control_log where id = $1`,
    [logId],
  );
  const row = rows[0];
  if (!row || row.reverted) throw new Error("invalid_choice");
  if (row.control === "heartbeat-pause") {
    await sql(`update world_heartbeat set paused = $1 where id = 'world'`, [row.old_value === "paused"]);
  } else if (row.control.startsWith("flag:")) {
    const flag = row.control.slice("flag:".length);
    await sql(`update mechanic_flags set enabled = $2, updated_at = now() where flag = $1`, [
      flag,
      row.old_value === "on",
    ]);
  } else {
    throw new Error("invalid_choice");
  }
  await sql(`update world_control_log set reverted = true where id = $1`, [logId]);
  await logWorldControl(owner, "control-revert", row.new_value, row.old_value);
}

export async function assertStateRate(owner: string) {
  const rows = await sql<{ window_start: string | Date; hits: number }>(
    `select window_start, hits from state_action_rate where actor_key = $1`,
    [owner],
  );
  const now = Date.now();
  const started = rows[0]?.window_start ? new Date(rows[0].window_start).getTime() : null;
  if (started === null || now - started >= 60_000) {
    await sql(
      `insert into state_action_rate (actor_key, window_start, hits) values ($1, now(), 1)
       on conflict (actor_key) do update set window_start = now(), hits = 1`,
      [owner],
    );
    return;
  }
  if ((rows[0]?.hits ?? 0) >= STATE_MINUTE_LIMIT) throw new Error("state_rate");
  await sql(`update state_action_rate set hits = hits + 1 where actor_key = $1`, [owner]);
}

const publicWorldHits = new Map<string, { start: number; count: number }>();

export function allowPublicWorldRead(bucket: string, now = Date.now()): boolean {
  const current = publicWorldHits.get(bucket);
  if (!current || now - current.start >= 60_000) {
    publicWorldHits.set(bucket, { start: now, count: 1 });
    return true;
  }
  if (current.count >= PUBLIC_WORLD_MINUTE_LIMIT) return false;
  current.count += 1;
  return true;
}
