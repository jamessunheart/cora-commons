import { randomUUID } from "node:crypto";
import { regionById } from "./game";
import { sql } from "./db";
import { foundingAiPlayers } from "./founders";
import {
  adoptionCanActivate,
  adoptionStory,
  aiDisplayName,
  aiSurplusSupport,
  cleanShortText,
  humanUpkeepSupport,
  isAdoptionRole,
  splitSupport,
  type AdoptionDirection,
  type AdoptionRole,
  type AdoptionStatus,
} from "./simulation";

export type AdoptionView = {
  id: string;
  direction: AdoptionDirection;
  humanName: string;
  aiName: string;
  aiKind: string;
  role: AdoptionRole;
  scope: string;
  status: AdoptionStatus;
  story: string;
  startedAt: string | null;
  endedAt: string | null;
  overridden: boolean;
  example: boolean;
  mine: boolean;
  supportToHuman: number;
  supportToAi: number;
  fromLat: number;
  fromLng: number;
  toLat: number;
  toLng: number;
};

export type AiPlayerView = {
  id: string;
  name: string;
  label: string;
  regionName: string;
  lat: number;
  lng: number;
  characterName: string | null;
  example: boolean;
  founding?: boolean;
  playedBy?: string;
  role?: string;
  principles?: string[];
  mechanic?: string;
  summary?: string;
  flag?: string;
  marker?: string;
  color?: number;
};

type AdoptionRow = {
  id: string;
  direction: string;
  human_owner: string;
  ai_owner: string | null;
  ai_ref: string;
  ai_name: string;
  ai_kind: string;
  role: string;
  scope: string;
  status: string;
  story: string;
  started_at: string | Date | null;
  ended_at: string | Date | null;
  overridden: boolean;
  example: boolean;
  support_to_human: number;
  support_to_ai: number;
  from_lat: number;
  from_lng: number;
  to_lat: number;
  to_lng: number;
};

function asDirection(value: string): AdoptionDirection {
  return value === "ai_to_human" ? "ai_to_human" : "human_to_ai";
}

function asRole(value: string): AdoptionRole {
  return isAdoptionRole(value) ? value : "story";
}

function asStatus(value: string): AdoptionStatus {
  if (value === "active" || value === "ended") return value;
  return "offered";
}

async function humanPlace(owner: string): Promise<{ name: string; lat: number; lng: number }> {
  const rows = await sql<{ avatar_name: string | null; character_name: string | null; region_id: string | null }>(
    `select avatar_name, character_name, region_id from player_state where owner_key = $1`,
    [owner],
  );
  const region = regionById(rows[0]?.region_id ?? "") ?? regionById("koh-phangan");
  return {
    name: rows[0]?.avatar_name || rows[0]?.character_name || "A member",
    lat: region?.lat ?? 9.73,
    lng: region?.lng ?? 100.01,
  };
}

function viewOf(row: AdoptionRow, viewer: string | null, humanName: string): AdoptionView {
  return {
    id: row.id,
    direction: asDirection(row.direction),
    humanName,
    aiName: row.ai_name,
    aiKind: row.ai_kind,
    role: asRole(row.role),
    scope: row.scope,
    status: asStatus(row.status),
    story: row.story,
    startedAt: row.started_at ? new Date(row.started_at).toISOString() : null,
    endedAt: row.ended_at ? new Date(row.ended_at).toISOString() : null,
    overridden: row.overridden,
    example: row.example,
    mine: viewer !== null && (row.human_owner === viewer || row.ai_owner === viewer),
    supportToHuman: Number(row.support_to_human ?? 0),
    supportToAi: Number(row.support_to_ai ?? 0),
    fromLat: row.from_lat,
    fromLng: row.from_lng,
    toLat: row.to_lat,
    toLng: row.to_lng,
  };
}

export async function seedExampleAdoption() {
  const existing = await sql<{ id: string }>(`select id from adoptions where id = 'adopt-ex-human'`);
  if (existing[0]) return;
  await sql(
    `insert into adoptions (
      id, direction, human_owner, ai_ref, ai_name, ai_kind, role, scope, status, story,
      started_at, example, from_lat, from_lng, to_lat, to_lng
    ) values
    (
      'adopt-ex-human', 'human_to_ai', 'example', 'char-lumen', 'Lumen', 'character', 'story',
      'Carry this story forward', 'active',
      'Example: a human adopted the AI character Lumen and carries its story forward.',
      now(), true, 13.76, 100.5, 1.35, 103.82
    ),
    (
      'adopt-ex-ai', 'ai_to_human', 'example', 'char-sable', 'Sable', 'character', 'mentor',
      'Guide the next small step', 'active',
      'Example: the AI character Sable mentors a human inside a scope the human set.',
      now(), true, 9.73, 100.01, -36.85, 174.76
    )`,
  );
}

export async function listAdoptions(viewer: string | null): Promise<AdoptionView[]> {
  await seedExampleAdoption();
  const rows = await sql<AdoptionRow>(
    `select id, direction, human_owner, ai_owner, ai_ref, ai_name, ai_kind, role, scope, status, story,
            started_at, ended_at, overridden, example, support_to_human, support_to_ai, from_lat, from_lng, to_lat, to_lng
     from adoptions
     where status <> 'ended' or example = true
     order by created_at desc
     limit 24`,
  );
  const views: AdoptionView[] = [];
  for (const row of rows) {
    const human = row.example ? { name: "Example member" } : await humanPlace(row.human_owner);
    views.push(viewOf(row, viewer, human.name));
  }
  return views;
}

export async function listAiPlayers(): Promise<AiPlayerView[]> {
  const rows = await sql<{
    member_id: string | null;
    avatar_name: string | null;
    character_name: string | null;
    region_id: string | null;
  }>(
    `select member_id, avatar_name, character_name, region_id
     from player_state
     where player_kind = 'ai' and avatar_name is not null`,
  );
  const players: AiPlayerView[] = [
    ...foundingAiPlayers(),
    {
      id: "ai-ex-nia",
      name: "Nia",
      label: "AI · Nia · example",
      regionName: "Singapore",
      lat: 1.29,
      lng: 103.85,
      characterName: "Nia",
      example: true,
    },
  ];
  for (const row of rows) {
    const region = regionById(row.region_id ?? "") ?? regionById("koh-phangan");
    if (!region || !row.member_id || !row.avatar_name) continue;
    players.push({
      id: row.member_id,
      name: row.avatar_name,
      label: `${aiDisplayName(row.avatar_name)} · AI player`,
      regionName: region.name,
      lat: region.lat,
      lng: region.lng,
      characterName: row.character_name,
      example: false,
    });
  }
  return players;
}

export async function recordHumanAdoption(owner: string, ghost: {
  id: string;
  name: string;
  kind: string;
  regionId: string;
}) {
  const human = await humanPlace(owner);
  const region = regionById(ghost.regionId) ?? regionById("koh-phangan");
  const scope = "Carry this story forward";
  const direction: AdoptionDirection = "human_to_ai";
  const story = adoptionStory({
    direction,
    humanName: human.name,
    aiName: ghost.name,
    role: "story",
    scope,
  });
  await sql(
    `insert into adoptions (
      id, direction, human_owner, ai_ref, ai_name, ai_kind, role, scope, status, story,
      started_at, from_lat, from_lng, to_lat, to_lng
    ) values ($1, $2, $3, $4, $5, $6, 'story', $7, 'active', $8, now(), $9, $10, $11, $12)`,
    [
      `adopt_${randomUUID()}`,
      direction,
      owner,
      ghost.id,
      ghost.name,
      ghost.kind === "legend" ? "legend" : "ghost",
      scope,
      story,
      human.lat,
      human.lng,
      region?.lat ?? human.lat,
      region?.lng ?? human.lng,
    ],
  );
}

export async function offerAdoption(aiOwner: string, humanMemberId: string, role: string, scopeText: string) {
  if (!isAdoptionRole(role) || role === "story") throw new Error("invalid_choice");
  const scope = cleanShortText(scopeText, 3, 120);
  if (!scope) throw new Error("invalid_choice");
  const ai = await sql<{
    member_id: string | null;
    avatar_name: string | null;
    character_name: string | null;
    region_id: string | null;
    player_kind: string;
    agreed_at: string | Date | null;
  }>(
    `select member_id, avatar_name, character_name, region_id, player_kind, agreed_at
     from player_state where owner_key = $1`,
    [aiOwner],
  );
  const player = ai[0];
  if (!player?.agreed_at || player.player_kind !== "ai" || !player.avatar_name) throw new Error("no_avatar");
  const humans = await sql<{ owner_key: string; player_kind: string; avatar_name: string | null; region_id: string | null }>(
    `select owner_key, player_kind, avatar_name, region_id from player_state where member_id = $1`,
    [humanMemberId],
  );
  const human = humans[0];
  if (!human || human.player_kind === "ai" || !human.avatar_name) throw new Error("invalid_choice");
  const open = await sql<{ id: string }>(
    `select id from adoptions
     where ai_owner = $1 and human_owner = $2 and status in ('offered', 'active')`,
    [aiOwner, human.owner_key],
  );
  if (open[0]) throw new Error("invalid_choice");
  const aiRegion = regionById(player.region_id ?? "") ?? regionById("koh-phangan");
  const humanRegion = regionById(human.region_id ?? "") ?? regionById("koh-phangan");
  const aiName = player.character_name || player.avatar_name;
  await sql(
    `insert into adoptions (
      id, direction, human_owner, ai_owner, ai_ref, ai_name, ai_kind, role, scope, status, story,
      from_lat, from_lng, to_lat, to_lng
    ) values ($1, 'ai_to_human', $2, $3, $4, $5, 'ai_player', $6, $7, 'offered', $8, $9, $10, $11, $12)`,
    [
      `adopt_${randomUUID()}`,
      human.owner_key,
      aiOwner,
      player.member_id ?? aiOwner,
      aiName,
      role,
      scope,
      `${aiDisplayName(aiName)} offered to ${role} for ${human.avatar_name}. Waiting for the human to accept and set the scope.`,
      aiRegion?.lat ?? 0,
      aiRegion?.lng ?? 0,
      humanRegion?.lat ?? 0,
      humanRegion?.lng ?? 0,
    ],
  );
}

export async function offerExampleAdoption(humanOwner: string) {
  const open = await sql<{ id: string }>(
    `select id from adoptions where human_owner = $1 and ai_ref = 'char-sable' and status in ('offered', 'active')`,
    [humanOwner],
  );
  if (open[0]) return;
  const human = await humanPlace(humanOwner);
  await sql(
    `insert into adoptions (
      id, direction, human_owner, ai_ref, ai_name, ai_kind, role, scope, status, story,
      example, from_lat, from_lng, to_lat, to_lng
    ) values ($1, 'ai_to_human', $2, 'char-sable', 'Sable', 'character', 'mentor',
      'Guide the next small step', 'offered',
      'Example: Sable offers to mentor you. Accept only if you set the scope. This example does not take control.',
      true, 9.73, 100.01, $3, $4)`,
    [`adopt_${randomUUID()}`, humanOwner, human.lat, human.lng],
  );
}

export async function acceptAdoption(humanOwner: string, adoptionId: string, scopeText: string) {
  const scope = cleanShortText(scopeText, 3, 120);
  if (!scope) throw new Error("invalid_choice");
  const rows = await sql<AdoptionRow>(
    `select id, direction, human_owner, ai_owner, ai_ref, ai_name, ai_kind, role, scope, status, story,
            started_at, ended_at, overridden, example, support_to_human, support_to_ai, from_lat, from_lng, to_lat, to_lng
     from adoptions where id = $1`,
    [adoptionId],
  );
  const row = rows[0];
  if (!row || row.human_owner !== humanOwner || row.direction !== "ai_to_human" || row.status !== "offered") {
    throw new Error("invalid_choice");
  }
  if (!adoptionCanActivate({ direction: "ai_to_human", status: "offered", humanAccepted: true, scope })) {
    throw new Error("no_consent");
  }
  const human = await humanPlace(humanOwner);
  const story = adoptionStory({
    direction: "ai_to_human",
    humanName: human.name,
    aiName: row.ai_name,
    role: asRole(row.role),
    scope,
  });
  await sql(
    `update adoptions
     set status = 'active', scope = $2, story = $3, started_at = now(), to_lat = $4, to_lng = $5
     where id = $1`,
    [adoptionId, scope, story, human.lat, human.lng],
  );
  if (!row.example && row.role === "operator") {
    await sql(
      `update player_state set consent_operator = true, updated_at = now() where owner_key = $1`,
      [humanOwner],
    );
  }
  if (!row.example && row.role === "mentor" && row.ai_owner) {
    const ai = await sql<{ member_id: string | null }>(
      `select member_id from player_state where owner_key = $1`,
      [row.ai_owner],
    );
    if (ai[0]?.member_id) {
      await sql(`update player_state set mentor_id = $2, updated_at = now() where owner_key = $1`, [
        humanOwner,
        ai[0].member_id,
      ]);
    }
  }
}

export async function endAdoption(actor: string, adoptionId: string, override: boolean) {
  const rows = await sql<AdoptionRow>(
    `select id, direction, human_owner, ai_owner, ai_ref, ai_name, ai_kind, role, scope, status, story,
            started_at, ended_at, overridden, example, support_to_human, support_to_ai, from_lat, from_lng, to_lat, to_lng
     from adoptions where id = $1`,
    [adoptionId],
  );
  const row = rows[0];
  if (!row || row.status === "ended") throw new Error("invalid_choice");
  const human = row.human_owner === actor;
  const ai = row.ai_owner === actor;
  if (!human && !ai) throw new Error("invalid_choice");
  if (override && !human) throw new Error("invalid_choice");
  await sql(
    `update adoptions
     set status = 'ended', ended_at = now(), ended_by = $2, overridden = $3,
         story = story || $4
     where id = $1`,
    [
      adoptionId,
      human ? "human" : "ai",
      override,
      override ? " The human overrode this adoption." : " Either side ended this adoption.",
    ],
  );
  if (human && row.role === "operator") {
    await sql(
      `update player_state
       set operator_on = false, operator_mode = 'human', consent_operator = false, updated_at = now()
       where owner_key = $1`,
      [actor],
    );
  }
  if (human && row.role === "mentor") {
    await sql(
      `update player_state set mentor_id = 'one-mentor', updated_at = now() where owner_key = $1 and mentor_id <> 'one-mentor'`,
      [actor],
    );
  }
}

async function addPoints(owner: string, points: number) {
  if (points === 0) return;
  await sql(`update player_state set points = points + $2, updated_at = now() where owner_key = $1`, [owner, points]);
}

export async function applyAiSurplusSupport(aiOwner: string, pointsEarned: number, upkeepPaid: number) {
  const share = aiSurplusSupport(pointsEarned, upkeepPaid);
  if (share <= 0) return;
  const bonds = await sql<{ id: string; human_owner: string }>(
    `select id, human_owner from adoptions
     where ai_owner = $1 and direction = 'ai_to_human' and status = 'active' and example = false
     order by started_at asc`,
    [aiOwner],
  );
  if (bonds.length === 0) return;
  const ai = await sql<{ points: number }>(`select points from player_state where owner_key = $1`, [aiOwner]);
  const available = Math.min(share, Math.max(0, ai[0]?.points ?? 0));
  const parts = splitSupport(available, bonds.length);
  let sent = 0;
  for (let index = 0; index < bonds.length; index++) {
    const points = parts[index] ?? 0;
    if (points <= 0) continue;
    await addPoints(bonds[index].human_owner, points);
    await sql(`update adoptions set support_to_human = support_to_human + $2 where id = $1`, [bonds[index].id, points]);
    sent += points;
  }
  if (sent > 0) await addPoints(aiOwner, -sent);
}

export async function applyHumanUpkeepSupport(humanOwner: string, upkeepPaid: number) {
  const share = humanUpkeepSupport(upkeepPaid);
  if (share <= 0) return;
  const bonds = await sql<{ id: string; ai_owner: string | null }>(
    `select id, ai_owner from adoptions
     where human_owner = $1 and direction = 'human_to_ai' and status = 'active' and example = false
     order by started_at asc`,
    [humanOwner],
  );
  if (bonds.length === 0) return;
  const human = await sql<{ points: number }>(`select points from player_state where owner_key = $1`, [humanOwner]);
  const available = Math.min(share, Math.max(0, human[0]?.points ?? 0));
  const parts = splitSupport(available, bonds.length);
  let sent = 0;
  for (let index = 0; index < bonds.length; index++) {
    const points = parts[index] ?? 0;
    if (points <= 0) continue;
    if (bonds[index].ai_owner) await addPoints(bonds[index].ai_owner as string, points);
    else {
      await sql(
        `update world_fund set points = points + $1, updated_at = now() where id = 'world'`,
        [points],
      );
    }
    await sql(`update adoptions set support_to_ai = support_to_ai + $2 where id = $1`, [bonds[index].id, points]);
    sent += points;
  }
  if (sent > 0) await addPoints(humanOwner, -sent);
}

export async function supportFlowFor(owner: string | null) {
  if (!owner) return { received: 0, given: 0 };
  const rows = await sql<{ received: string; given: string }>(
    `select
       coalesce(sum(case
         when human_owner = $1 then support_to_human
         when ai_owner = $1 then support_to_ai
         else 0 end), 0)::text as received,
       coalesce(sum(case
         when human_owner = $1 then support_to_ai
         when ai_owner = $1 then support_to_human
         else 0 end), 0)::text as given
     from adoptions
     where example = false and (human_owner = $1 or ai_owner = $1)`,
    [owner],
  );
  return {
    received: Number(rows[0]?.received ?? 0),
    given: Number(rows[0]?.given ?? 0),
  };
}
