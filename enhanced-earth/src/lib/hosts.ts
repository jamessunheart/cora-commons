import { randomUUID } from "node:crypto";
import { regionById } from "./game";
import { sql } from "./db";
import {
  cleanHostName,
  cleanJoinCode,
  EXAMPLE_HOST_MARK,
  hostActivityPoints,
  hostKindLabel,
  hostSurplus,
  hostUpkeep,
  isHostKind,
  sharedBuildUnlocked,
  SHARED_BUILD_BONUS,
} from "./hostRules";

export type HostView = {
  id: string;
  name: string;
  kind: string;
  kindLabel: string;
  regionId: string;
  regionLabel: string;
  lat: number;
  lng: number;
  joinCode: string | null;
  walkIn: boolean;
  status: string;
  example: boolean;
  mark: string;
  joined: { name: string; mine: boolean }[];
  joinCount: number;
  pointsEarned: number;
  upkeepPaid: number;
  surplus: number;
  sharedBuild: boolean;
  sharedBuildOpen: boolean;
  localMissions: { id: string; goal: string; status: string; example: boolean }[];
};

type HostRow = {
  id: string;
  name: string;
  kind: string;
  region_id: string;
  region_label: string;
  lat: number;
  lng: number;
  join_code: string | null;
  status: string;
  example: boolean;
  bonus_points: number;
  shared_build: boolean;
  proposed_by: string | null;
};

async function hostByCode(code: string): Promise<HostRow | null> {
  const clean = cleanJoinCode(code);
  if (!clean) return null;
  const rows = await sql<HostRow>(
    `select id, name, kind, region_id, region_label, lat, lng, join_code, status, example, bonus_points, shared_build, proposed_by
     from host_locations where join_code = $1 and status = 'active'`,
    [clean],
  );
  return rows[0] ?? null;
}

export async function joinHost(owner: string, code: string) {
  const host = await hostByCode(code);
  if (!host) throw new Error("invalid_choice");
  const players = await sql<{ avatar_name: string | null }>(
    `select avatar_name from player_state where owner_key = $1`,
    [owner],
  );
  if (!players[0]?.avatar_name) throw new Error("no_avatar");
  await sql(
    `insert into host_joins (host_id, owner_key) values ($1, $2)
     on conflict (host_id, owner_key) do nothing`,
    [host.id, owner],
  );
  await sql(
    `update player_state
     set host_id = $2, spawn_lat = $3, spawn_lng = $4, region_id = $5,
         partner_host = true, updated_at = now()
     where owner_key = $1`,
    [owner, host.id, host.lat, host.lng, host.region_id],
  );
  await sql(
    `insert into player_history (owner_key, kind, summary, points_delta, credits_delta)
     values ($1, 'host', $2, 0, 0)`,
    [owner, `You joined ${host.name}. Your point is at that host.`],
  );
}

export async function proposeHost(owner: string, nameText: string, kind: string, regionId: string) {
  const players = await sql<{ membership_level: string; avatar_name: string | null }>(
    `select membership_level, avatar_name from player_state where owner_key = $1`,
    [owner],
  );
  if (!players[0]?.avatar_name) throw new Error("no_avatar");
  if (players[0].membership_level !== "steward") throw new Error("need_steward");
  const name = cleanHostName(nameText);
  const region = regionById(regionId);
  if (!name || !isHostKind(kind) || !region) throw new Error("invalid_choice");
  const id = `host_${randomUUID()}`;
  await sql(
    `insert into host_locations (
      id, name, kind, region_id, region_label, lat, lng, status, example, proposed_by
    ) values ($1, $2, $3, $4, $5, $6, $7, 'proposed', false, $8)`,
    [id, name, kind, region.id, region.name, region.lat, region.lng, owner],
  );
}

export async function acceptHost(owner: string, hostId: string) {
  const players = await sql<{ membership_level: string }>(
    `select membership_level from player_state where owner_key = $1`,
    [owner],
  );
  if (players[0]?.membership_level !== "steward") throw new Error("need_steward");
  const rows = await sql<{ id: string; status: string }>(
    `select id, status from host_locations where id = $1`,
    [hostId],
  );
  if (!rows[0] || rows[0].status !== "proposed") throw new Error("invalid_choice");
  const code = randomUUID().replace(/-/g, "").slice(0, 10);
  await sql(
    `update host_locations set status = 'active', join_code = $2 where id = $1`,
    [hostId, code],
  );
}

export async function placeSharedBuild(owner: string, hostId: string) {
  const joined = await sql<{ owner_key: string }>(
    `select owner_key from host_joins where host_id = $1 and owner_key = $2`,
    [hostId, owner],
  );
  if (!joined[0]) throw new Error("invalid_choice");
  const count = await sql<{ n: number | string }>(
    `select count(*)::int as n from host_joins where host_id = $1`,
    [hostId],
  );
  if (!sharedBuildUnlocked(Number(count[0]?.n ?? 0))) throw new Error("need_gathering");
  const hosts = await sql<{ shared_build: boolean; name: string }>(
    `select shared_build, name from host_locations where id = $1 and status = 'active'`,
    [hostId],
  );
  if (!hosts[0] || hosts[0].shared_build) throw new Error("invalid_choice");
  await sql(
    `update host_locations
     set shared_build = true, bonus_points = bonus_points + $2
     where id = $1`,
    [hostId, SHARED_BUILD_BONUS],
  );
  await sql(
    `insert into player_history (owner_key, kind, summary, points_delta, credits_delta)
     values ($1, 'host', $2, 0, 0)`,
    [owner, `A shared build opened at ${hosts[0].name}. The host earned ${SHARED_BUILD_BONUS} illustrative points.`],
  );
}

export async function listHosts(viewer: string | null, walkInCode = ""): Promise<HostView[]> {
  const rows = await sql<HostRow>(
    `select id, name, kind, region_id, region_label, lat, lng, join_code, status, example, bonus_points, shared_build, proposed_by
     from host_locations
     order by example desc, created_at asc`,
  );
  const views: HostView[] = [];
  for (const row of rows) {
    const joins = await sql<{ owner_key: string; avatar_name: string | null }>(
      `select host_joins.owner_key, player_state.avatar_name
       from host_joins
       join player_state on player_state.owner_key = host_joins.owner_key
       where host_joins.host_id = $1
       order by host_joins.joined_at asc`,
      [row.id],
    );
    const upkeepRows = await sql<{ upkeep: number | string | null }>(
      `select coalesce(sum(player_state.upkeep_paid), 0)::int as upkeep
       from host_joins
       join player_state on player_state.owner_key = host_joins.owner_key
       where host_joins.host_id = $1`,
      [row.id],
    );
    const missions = await sql<{ id: string; goal: string; status: string; example: boolean }>(
      `select id, goal, status, example from missions where region_id = $1 order by created_at desc limit 4`,
      [row.region_id],
    );
    const joinCount = joins.length;
    const pointsEarned = hostActivityPoints(Number(upkeepRows[0]?.upkeep ?? 0), row.bonus_points);
    const upkeepPaid = hostUpkeep(joinCount);
    const signedOut = viewer === null || viewer.startsWith("guest:");
    const hostSteward = viewer ? await isHostSteward(viewer, row.id, row) : false;
    const walkIn = Boolean(walkInCode && row.join_code && walkInCode === row.join_code);
    const visibleJoins = [];
    if (!signedOut) {
      for (const item of joins) {
        const opted = await sql<{ host_name_public: boolean }>(
          `select host_name_public from player_state where owner_key = $1`,
          [item.owner_key],
        );
        const mine = item.owner_key === viewer;
        const { hostMemberNameVisible } = await import("./reviewRules");
        if (!hostMemberNameVisible({ signedOut, optedIn: Boolean(opted[0]?.host_name_public), mine })) continue;
        visibleJoins.push({
          name: item.avatar_name || "A member",
          mine,
        });
      }
    }
    const { hostJoinCodeVisible } = await import("./reviewRules");
    views.push({
      id: row.id,
      name: row.name,
      kind: row.kind,
      kindLabel: hostKindLabel(row.kind),
      regionId: row.region_id,
      regionLabel: row.region_label,
      lat: row.lat,
      lng: row.lng,
      joinCode: row.status === "active" && hostJoinCodeVisible({ signedIn: !signedOut, hostSteward }) ? row.join_code : null,
      walkIn,
      status: row.status,
      example: row.example,
      mark: row.example ? EXAMPLE_HOST_MARK : row.status === "proposed" ? "Proposed host" : "Partner Host",
      joined: visibleJoins,
      joinCount,
      pointsEarned,
      upkeepPaid,
      surplus: hostSurplus(pointsEarned, upkeepPaid),
      sharedBuild: row.shared_build,
      sharedBuildOpen: sharedBuildUnlocked(joinCount),
      localMissions: missions,
    });
  }
  return views;
}

async function isHostSteward(viewer: string, hostId: string, row: HostRow): Promise<boolean> {
  if (row.proposed_by === viewer) return true;
  const { configuredOwnerSub, accountSub } = await import("./worldControls");
  const { isClaimedOwner } = await import("./ownerClaim");
  const localOwner = configuredOwnerSub();
  if (localOwner && (viewer === localOwner || accountSub(viewer) === localOwner)) return true;
  if (await isClaimedOwner(viewer)) return true;
  const level = await sql<{ membership_level: string }>(
    `select membership_level from player_state where owner_key = $1`,
    [viewer],
  );
  if (level[0]?.membership_level !== "steward") return false;
  const joined = await sql<{ owner_key: string }>(
    `select owner_key from host_joins where host_id = $1 and owner_key = $2`,
    [hostId, viewer],
  );
  return Boolean(joined[0]);
}

export async function setHostNamePublic(owner: string, optedIn: boolean) {
  await sql(`update player_state set host_name_public = $2, updated_at = now() where owner_key = $1`, [owner, optedIn]);
}

export async function partnerHostFor(owner: string | null): Promise<boolean> {
  if (!owner) return false;
  const rows = await sql<{ partner_host: boolean }>(
    `select partner_host from player_state where owner_key = $1`,
    [owner],
  );
  return Boolean(rows[0]?.partner_host);
}
