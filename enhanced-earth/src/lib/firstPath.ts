import { randomUUID } from "node:crypto";
import { regionById } from "./game";
import { sql } from "./db";
import {
  adoptionStory,
  mentorBonusCredits,
  ONE_MENTOR_ID,
} from "./simulation";
import {
  avatarNameFromLegend,
  canGenerateBuilderInvite,
  FIRST_MISSION,
  founderById,
  foundingFiveOpen,
  isFounderAdoptMode,
} from "./firstPathRules";

type PathRow = {
  agreed_at: string | Date | null;
  legend_name: string | null;
  character_name: string | null;
  avatar_name: string | null;
  player_kind: string;
  first_path_done: boolean;
  founding_five: boolean;
  builder_invite: string | null;
  first_mission: string | null;
  adopted_founder: string | null;
};

async function pathRow(owner: string): Promise<PathRow> {
  await sql(`insert into player_state (owner_key) values ($1) on conflict (owner_key) do nothing`, [owner]);
  const rows = await sql<PathRow>(
    `select agreed_at, legend_name, character_name, avatar_name, player_kind,
            first_path_done, founding_five, builder_invite, first_mission, adopted_founder
     from player_state where owner_key = $1`,
    [owner],
  );
  return rows[0];
}

async function addHistory(owner: string, kind: string, summary: string) {
  await sql(
    `insert into player_history (owner_key, kind, summary, points_delta, credits_delta)
     values ($1, $2, $3, 0, 0)`,
    [owner, kind, summary],
  );
}

export async function awardFoundingFive(owner: string) {
  const row = await pathRow(owner);
  if (!row.avatar_name || row.player_kind === "ai" || row.founding_five) return;
  if (owner.startsWith("guest:")) return;
  const counted = await sql<{ n: number | string }>(
    `select count(*)::int as n from player_state
     where founding_five = true and coalesce(player_kind, 'human') <> 'ai'`,
  );
  if (!foundingFiveOpen(Number(counted[0]?.n ?? 0))) return;
  await sql(
    `update player_state set founding_five = true, updated_at = now()
     where owner_key = $1 and founding_five = false`,
    [owner],
  );
  const holders = await sql<{ owner_key: string }>(
    `select owner_key from player_state
     where founding_five = true and coalesce(player_kind, 'human') <> 'ai'
     order by updated_at asc, owner_key asc`,
  );
  if (holders.length > 5 && !holders.slice(0, 5).some((item) => item.owner_key === owner)) {
    await sql(`update player_state set founding_five = false where owner_key = $1`, [owner]);
    return;
  }
  await addHistory(owner, "founding", "You are one of the Founding 5 human members.");
}

export async function firstPathSnapshot(owner: string | null) {
  if (!owner) {
    return {
      firstPathDone: false,
      foundingFive: false,
      builderInvite: null as string | null,
      firstMission: null as string | null,
      adoptedFounder: null as string | null,
    };
  }
  const row = await pathRow(owner);
  return {
    firstPathDone: Boolean(row.first_path_done || row.avatar_name),
    foundingFive: Boolean(row.founding_five),
    builderInvite: row.builder_invite,
    firstMission: row.first_mission,
    adoptedFounder: row.adopted_founder,
  };
}

export async function skipFirstPath(owner: string) {
  await pathRow(owner);
  await sql(
    `update player_state
     set intro_seen = true, first_path_done = true, updated_at = now()
     where owner_key = $1`,
    [owner],
  );
}

export async function adoptFounder(owner: string, founderId: string, mode: string) {
  if (!isFounderAdoptMode(mode)) throw new Error("invalid_choice");
  const founder = founderById(founderId);
  if (!founder) throw new Error("invalid_choice");
  const row = await pathRow(owner);
  if (!row.agreed_at) throw new Error("need_agreement");
  if (!row.legend_name) throw new Error("need_legend");
  if (row.player_kind === "ai") throw new Error("invalid_choice");
  if (row.character_name && row.adopted_founder && row.adopted_founder !== founder.id) {
    throw new Error("character_exists");
  }
  if (!row.character_name) {
    const role = founder.role.slice(0, 40);
    await sql(
      `update player_state
       set character_name = $2, character_role = $3, adopted_founder = $4, updated_at = now()
       where owner_key = $1`,
      [owner, founder.name, role, founder.id],
    );
    await sql(
      `insert into mentor_checks (mentee_key, milestone_id, checked_by)
       values ($1, 'character', 'world')
       on conflict (mentee_key, milestone_id) do nothing`,
      [owner],
    );
    await sql(
      `update mentor_accounts
       set credits_earned = credits_earned + $2
       where mentor_id = $1`,
      [ONE_MENTOR_ID, mentorBonusCredits("guidance")],
    );
    await addHistory(owner, "character", `${founder.name} is your ONE AI Character. Home label: FullPotential.AI.`);
  } else if (!row.adopted_founder) {
    await sql(
      `update player_state set adopted_founder = $2, updated_at = now() where owner_key = $1`,
      [owner, founder.id],
    );
  }

  const open = await sql<{ id: string }>(
    `select id from adoptions
     where human_owner = $1 and ai_ref = $2 and status in ('offered', 'active')`,
    [owner, founder.id],
  );
  if (open[0]) return;

  const humanName = row.legend_name.replace(/^The Legend of\s+/i, "") || "A member";
  const home = regionById("koh-phangan");
  const direction = mode === "adopt" ? "human_to_ai" : "ai_to_human";
  const role = mode === "adopt" ? "story" : "mentor";
  const scope = mode === "adopt" ? "Carry this founding story forward" : "Guide the first mission";
  const story = adoptionStory({
    direction,
    humanName,
    aiName: founder.name,
    role,
    scope,
  });
  await sql(
    `insert into adoptions (
      id, direction, human_owner, ai_ref, ai_name, ai_kind, role, scope, status, story,
      started_at, from_lat, from_lng, to_lat, to_lng
    ) values ($1, $2, $3, $4, $5, 'founder', $6, $7, 'active', $8, now(), $9, $10, $11, $12)`,
    [
      `adopt_${randomUUID()}`,
      direction,
      owner,
      founder.id,
      founder.name,
      role,
      scope,
      story,
      founder.lat,
      founder.lng,
      home?.lat ?? 9.73,
      home?.lng ?? 100.01,
    ],
  );
  await addHistory(
    owner,
    "adoption",
    mode === "adopt"
      ? `You adopted AI · ${founder.name}.`
      : `AI · ${founder.name} adopted you. You set the scope: ${scope}.`,
  );
}

export async function lightFirstPoint(owner: string, hostCode = "", guide = true) {
  const row = await pathRow(owner);
  if (!row.agreed_at) throw new Error("need_agreement");
  if (!row.legend_name) throw new Error("need_legend");
  if (!row.character_name) throw new Error("need_character");
  if (!row.avatar_name) {
    const name = avatarNameFromLegend(row.legend_name);
    const region = regionById("koh-phangan");
    if (!region) throw new Error("invalid_choice");
    await sql(
      `update player_state
       set avatar_name = $2, region_id = $3, contribution = 'helping', stage = 'Moment',
           points = 0, credits = 0, play_for_me = false, intro_seen = true,
           membership_level = 'explorer', mentor_id = $4, last_tick_at = now(), updated_at = now()
       where owner_key = $1`,
      [owner, name, region.id, ONE_MENTOR_ID],
    );
    await sql(
      `insert into mentor_checks (mentee_key, milestone_id, checked_by)
       values ($1, 'avatar', 'world')
       on conflict (mentee_key, milestone_id) do nothing`,
      [owner],
    );
    await sql(
      `insert into world_events (avatar_name, kind, summary, points_delta, example)
       values ($1, 'created', $2, 0, false)`,
      [name, `${name} placed an avatar in ${region.name}.`],
    );
    await addHistory(owner, "created", `${name} began a Moment in ${region.name}. Your point is on the map.`);
  }
  if (hostCode) {
    const { joinHost } = await import("./hosts");
    await joinHost(owner, hostCode);
  }
  await sql(
    `update player_state
     set first_mission = coalesce(first_mission, $2),
         first_path_done = true,
         intro_seen = true,
         updated_at = now()
     where owner_key = $1`,
    [owner, FIRST_MISSION],
  );
  await awardFoundingFive(owner);
  const latest = await pathRow(owner);
  if (!latest.first_mission) return;
  await addHistory(owner, "mission", `The ONE Mentor offered: ${latest.first_mission}`);
  const { guideFirstMission } = await import("./wayfinder");
  await guideFirstMission(owner, !guide);
}

export async function generateBuilderInvite(owner: string, signedIn: boolean) {
  const row = await pathRow(owner);
  if (!canGenerateBuilderInvite({ signedIn, member: Boolean(row.avatar_name) })) {
    throw new Error("need_member");
  }
  if (row.builder_invite) return row.builder_invite;
  const code = randomUUID().replace(/-/g, "").slice(0, 10);
  await sql(
    `update player_state set builder_invite = $2, updated_at = now()
     where owner_key = $1 and builder_invite is null`,
    [owner, code],
  );
  const latest = await pathRow(owner);
  return latest.builder_invite ?? code;
}
