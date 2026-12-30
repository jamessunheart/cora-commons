import { randomUUID } from "node:crypto";
import {
  contributionById,
  EXAMPLE_AVATARS,
  regionById,
  type Stage,
} from "./game";
import {
  EXAMPLE_BONDS,
  EXAMPLE_CHARACTERS,
  EXAMPLE_MENTORS,
  EXAMPLE_VISIONS,
  LEGENDS,
  mentorById,
} from "./examples";
import { sql } from "./db";
import { listParcels, parcelMeter, parcelNarration, parcelSupportFor, tendParcelsIfDue } from "./parcels";
import { awardFoundingFive, firstPathSnapshot } from "./firstPath";
import { listHosts, partnerHostFor } from "./hosts";
import { clearJoyFor, joyLiftFor, listJoyMoments } from "./joy";
import { assertJoinsOpen, joinsPaused, listModerationLegends } from "./guest";
import { isClaimedOwner } from "./ownerClaim";
import { publicTextAllowed } from "./guestRules";
import { publicLegendName, publicMentorName, viewerIsSignedOut } from "./reviewRules";
import {
  assertCanControlWorld,
  assertControlRate,
  canControlWorld,
  listWorldControls,
  logWorldControl,
} from "./worldControls";
import {
  AI_CHARACTER_HOME,
  CATCH_UP_CAP_SECONDS,
  canSpawnDrone,
  droneYield,
  characterLevel,
  characterStory,
  isLevelId,
  levelById,
  MILESTONES,
  milestonesFor,
  MENTOR_OPERATOR_CREDITS_PER_MINUTE,
  MENTOR_UPKEEP_CREDITS_PER_MINUTE,
  mentorBonusCredits,
  mentorOperatorYield,
  mentorReward,
  nextLevel,
  ONE_MENTOR_ID,
  pathComplete,
  PILLARS,
  POINTS_PER_SECOND,
  resolveOperatorMode,
  stageForPoints,
  stubOutcome,
  sustainability,
  trustScore,
  workYield,
  allowedOperatorModes,
  DEFAULT_CONSENT,
  HEARTBEAT_MS,
  heartbeatPlan,
  missionInvite,
  narrateMission,
  newsHeadline,
  narrateLegendDescent,
  storyArcFrom,
  optimizationScore,
  regionNeeds,
  type ConsentScope,
  type LevelId,
  type OperatorMode,
} from "./simulation";
import {
  addDecisionRecord,
  askLegend,
  createSpreadInvite,
  legendExtras,
  letLegendDecide,
  overrideLegendDecision,
  redeemSpread,
  resonanceMapFor,
  respondPrincipleInvite,
  revertLegendDecision,
  revokeCovenant,
  saveCovenant,
  setDecisionScope,
} from "./legendWorld";
import { REGIONS } from "./game";
import {
  applyAiSurplusSupport,
  applyHumanUpkeepSupport,
  listAdoptions,
  listAiPlayers,
  offerExampleAdoption,
  recordHumanAdoption,
  seedExampleAdoption,
  supportFlowFor,
} from "./adoption";
import { listAiActions, listAiTokens } from "./aiPlayers";
import { buildersWorld } from "./builders";
import { foundingPlay, playerDormant } from "./founderPlay";
import type {
  BondView,
  CharacterView,
  HistoryItem,
  MentorView,
  MilestoneView,
  PlayerAvatar,
  WorldMember,
  WorldSnapshot,
  WorldVision,
} from "./types";

type StateRow = {
  intro_seen: boolean;
  agreed_at: string | Date | null;
  avatar_name: string | null;
  region_id: string | null;
  contribution: string | null;
  stage: string;
  points: number;
  credits: number;
  play_for_me: boolean;
  last_tick_at: string | Date;
  membership_level: string;
  operator_on: boolean;
  operator_choice: boolean;
  upkeep_paid: number;
  member_id: string | null;
  mentor_id: string;
  offers_mentor: boolean;
  character_name: string | null;
  character_role: string | null;
  operator_mode: string;
  operator_feedback: number;
  honest_contributions: number;
  consent_mentor: boolean;
  consent_operator: boolean;
  consent_drone: boolean;
  consent_autonomous: boolean;
  consent_missions: boolean;
  legend_guide: string | null;
  legend_name: string | null;
  player_kind: string;
  host_id: string | null;
  spawn_lat: number | null;
  spawn_lng: number | null;
  partner_host: boolean;
  guest: boolean;
  hidden: boolean;
  public_display: boolean;
};

type HistoryRow = {
  id: number | string;
  kind: string;
  summary: string;
  points_delta: number;
  credits_delta: number;
  created_at: string | Date;
};

const STATE_COLUMNS = `intro_seen, agreed_at, avatar_name, region_id, contribution, stage, points, credits,
  play_for_me, last_tick_at, membership_level, operator_on, operator_choice, upkeep_paid,
  member_id, mentor_id, offers_mentor, character_name, character_role, operator_mode,
  operator_feedback, honest_contributions, consent_mentor, consent_operator, consent_drone,
  consent_autonomous, consent_missions, legend_guide, legend_name, player_kind,
  host_id, spawn_lat, spawn_lng, partner_host, guest, hidden, public_display`;

function levelOf(value: string): LevelId {
  return isLevelId(value) ? value : "explorer";
}

async function ensurePlayer(owner: string): Promise<StateRow> {
  await sql(`insert into player_state (owner_key) values ($1) on conflict (owner_key) do nothing`, [owner]);
  const rows = await sql<StateRow>(`select ${STATE_COLUMNS} from player_state where owner_key = $1`, [owner]);
  const row = rows[0];
  if (!row.member_id) {
    const memberId = `m_${randomUUID()}`;
    await sql(`update player_state set member_id = $2 where owner_key = $1 and member_id is null`, [owner, memberId]);
    row.member_id = memberId;
  }
  return row;
}

async function addHistory(owner: string, kind: string, summary: string, pointsDelta: number) {
  await sql(
    `insert into player_history (owner_key, kind, summary, points_delta, credits_delta)
     values ($1, $2, $3, $4, 0)`,
    [owner, kind, summary, pointsDelta],
  );
}

async function addEvent(avatarName: string, kind: string, summary: string, points: number) {
  await sql(
    `insert into world_events (avatar_name, kind, summary, points_delta, example)
     values ($1, $2, $3, $4, false)`,
    [avatarName, kind, summary, points],
  );
}

async function addFund(points: number, operatorPoints: number, credits = 0) {
  if (points === 0 && operatorPoints === 0 && credits === 0) return;
  await sql(
    `update world_fund
     set points = points + $1, operator_points = operator_points + $2, credits = credits + $3, updated_at = now()
     where id = 'world'`,
    [points, operatorPoints, credits],
  );
}

async function mentorIdsFor(owner: string): Promise<string[]> {
  const rows = await sql<{ mentor_id: string }>(
    `select mentor_id from member_mentors where owner_key = $1 order by created_at`,
    [owner],
  );
  const ids = rows.map((row) => row.mentor_id);
  if (!ids.includes(ONE_MENTOR_ID)) ids.unshift(ONE_MENTOR_ID);
  return ids;
}

async function assignMentor(owner: string, mentorId: string) {
  await sql(
    `insert into member_mentors (owner_key, mentor_id) values ($1, $2) on conflict do nothing`,
    [owner, mentorId],
  );
}

async function creditMentor(mentorId: string, credits: number) {
  if (credits <= 0) return;
  const mentor = mentorById(mentorId);
  if (!mentor || mentor.kind !== "ai") return;
  await sql(
    `update mentor_accounts
     set credits_earned = credits_earned + $2,
         honest_contributions = honest_contributions + 1,
         updated_at = now()
     where mentor_id = $1`,
    [mentorId, credits],
  );
}

async function advanceMentorOperators() {
  const rows = await sql<{
    mentor_id: string;
    last_tick_at: string | Date;
    credits_earned: number;
    upkeep_paid: number;
    honest_contributions: number;
    charter_compliance: number;
    feedback: number;
    mode: string;
  }>(`select mentor_id, last_tick_at, credits_earned, upkeep_paid, honest_contributions, charter_compliance, feedback, mode from mentor_accounts`);
  for (const row of rows) {
    const elapsed = Math.max(0, (Date.now() - new Date(row.last_tick_at).getTime()) / 1000);
    const yielded = mentorOperatorYield(elapsed);
    const trust = trustScore({
      honestContributions: row.honest_contributions,
      charterCompliance: row.charter_compliance,
      feedback: row.feedback,
    });
    const mode = resolveOperatorMode(trust, row.mode);
    if (yielded.creditsEarned <= 0) {
      if (mode !== row.mode) {
        await sql(`update mentor_accounts set trust = $2, mode = $3, updated_at = now() where mentor_id = $1`, [
          row.mentor_id,
          trust,
          mode,
        ]);
      }
      continue;
    }
    await sql(
      `update mentor_accounts
       set credits_earned = credits_earned + $2,
           upkeep_paid = upkeep_paid + $3,
           surplus_to_fund = surplus_to_fund + $4,
           trust = $5,
           mode = $6,
           last_tick_at = now(),
           updated_at = now()
       where mentor_id = $1`,
      [row.mentor_id, yielded.creditsEarned, yielded.upkeepPaid, yielded.surplus, trust, mode],
    );
    await addFund(0, 0, yielded.surplus);
  }
}

async function readHistory(owner: string): Promise<HistoryItem[]> {
  const rows = await sql<HistoryRow>(
    `select id, kind, summary, points_delta, credits_delta, created_at
     from player_history where owner_key = $1
     order by created_at desc, id desc limit 40`,
    [owner],
  );
  return rows.map((row) => ({
    id: Number(row.id),
    kind: row.kind,
    summary: row.summary,
    pointsDelta: row.points_delta,
    creditsDelta: row.credits_delta,
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

async function checkedIds(owner: string): Promise<string[]> {
  const rows = await sql<{ milestone_id: string }>(
    `select milestone_id from mentor_checks where mentee_key = $1`,
    [owner],
  );
  return rows.map((row) => row.milestone_id);
}

async function markMilestone(owner: string, milestoneId: string, checkedBy: string) {
  await sql(
    `insert into mentor_checks (mentee_key, milestone_id, checked_by)
     values ($1, $2, $3)
     on conflict (mentee_key, milestone_id) do nothing`,
    [owner, milestoneId, checkedBy],
  );
}

function memberTrust(row: StateRow): number {
  return trustScore({
    honestContributions: row.honest_contributions,
    charterCompliance: row.agreed_at ? 90 : 20,
    feedback: row.operator_feedback,
  });
}

function toAvatar(row: StateRow, mentorIds: string[] = [row.mentor_id || ONE_MENTOR_ID]): PlayerAvatar | null {
  if (!row.avatar_name || !row.region_id || !row.contribution || !row.member_id) return null;
  const region = regionById(row.region_id);
  const contribution = contributionById(row.contribution);
  if (!region || !contribution) return null;
  const levelId = levelOf(row.membership_level);
  return {
    name: row.avatar_name,
    regionId: region.id,
    regionName: region.name,
    contribution: contribution.id,
    contributionLabel: contribution.label,
    stage: stageForPoints(row.points),
    levelId,
    levelLabel: levelById(levelId).label,
    points: row.points,
    credits: row.credits,
    playForMe: row.play_for_me,
    operatorOn: row.operator_on,
    operatorChoice: row.operator_choice,
    upkeepPaid: row.upkeep_paid,
    lat: row.spawn_lat == null ? region.lat : Number(row.spawn_lat),
    lng: row.spawn_lng == null ? region.lng : Number(row.spawn_lng),
    mentorId: row.mentor_id || ONE_MENTOR_ID,
    mentorIds,
    offersMentor: row.offers_mentor,
    memberId: row.member_id,
    characterName: row.character_name,
    characterRole: row.character_role,
    operatorMode: resolveOperatorMode(memberTrust(row), row.operator_mode),
    operatorTrust: memberTrust(row),
    operatorName: row.player_kind === "ai" ? "AI player" : "Example operator",
    ai: row.player_kind === "ai",
  };
}

export async function advancePlayer(owner: string, noteAway: boolean) {
  const row = await ensurePlayer(owner);
  if (!row.play_for_me || !row.avatar_name) {
    await sql(`update player_state set last_tick_at = now(), updated_at = now() where owner_key = $1`, [owner]);
    return { row: await ensurePlayer(owner), earned: null };
  }

  const last = new Date(row.last_tick_at).getTime();
  const elapsed = Math.max(0, (Date.now() - last) / 1000);
  const earned = workYield(elapsed, row.membership_level, row.operator_on);
  if (await playerDormant(owner)) {
    await sql(`update player_state set last_tick_at = now(), updated_at = now() where owner_key = $1`, [owner]);
    return { row: await ensurePlayer(owner), earned: null };
  }
  if (earned.pointsEarned <= 0) return { row, earned: null };

  const nextPoints = row.points + earned.pointsNet;
  const nextStage = stageForPoints(nextPoints);
  const nextTick = elapsed > CATCH_UP_CAP_SECONDS ? new Date() : new Date(last + earned.seconds * 1000);

  await sql(
    `update player_state
     set points = $2, stage = $3, upkeep_paid = upkeep_paid + $4, last_tick_at = $5, updated_at = now()
     where owner_key = $1`,
    [owner, nextPoints, nextStage, earned.upkeepPaid, nextTick.toISOString()],
  );
  await addFund(earned.toFund, earned.toOperator);
  if (row.player_kind === "ai") await applyAiSurplusSupport(owner, earned.pointsEarned, earned.upkeepPaid);
  else await applyHumanUpkeepSupport(owner, earned.upkeepPaid);

  if (earned.upkeepPaid > 0) {
    await markMilestone(owner, "upkeep", "world");
    await markMilestone(owner, "fund", "world");
  }

  if (row.operator_on && levelOf(row.membership_level) === "steward" && earned.upkeepPaid > 0) {
    const summary = `Example operator kept ${row.avatar_name}'s work moving. ${earned.toOperator} illustrative points went to the operator and ${earned.toFund} to the World Fund.`;
    await sql(
      `insert into operator_log (owner_key, summary, to_operator, to_fund) values ($1, $2, $3, $4)`,
      [owner, summary, earned.toOperator, earned.toFund],
    );
  }

  if (noteAway && elapsed >= 90) {
    await addHistory(
      owner,
      "away",
      `While you were away, ${row.avatar_name} earned ${earned.pointsEarned} illustrative points and paid ${earned.upkeepPaid} toward upkeep.`,
      earned.pointsNet,
    );
  } else if (nextStage !== row.stage) {
    await addHistory(owner, "stage", `${row.avatar_name} reached the ${nextStage} stage.`, earned.pointsNet);
  }

  return {
    row: await ensurePlayer(owner),
    earned:
      noteAway && elapsed >= 90
        ? {
            points: earned.pointsNet,
            upkeep: earned.upkeepPaid,
            toFund: earned.toFund,
            toOperator: earned.toOperator,
          }
        : null,
  };
}

async function syncFacts(owner: string, row: StateRow) {
  if (row.agreed_at) {
    await markMilestone(owner, "charter", "world");
    await assignMentor(owner, ONE_MENTOR_ID);
    await markMilestone(owner, "mentor-assigned", "world");
  }
  if (row.character_name) await markMilestone(owner, "character", "world");
  if (row.avatar_name) await markMilestone(owner, "avatar", "world");
  if (row.upkeep_paid > 0) {
    await markMilestone(owner, "upkeep", "world");
    await markMilestone(owner, "fund", "world");
  }
  if (row.operator_choice) await markMilestone(owner, "operator", "world");
  if (row.offers_mentor) await markMilestone(owner, "guide", "world");

  const goals = await sql<{ n: string }>(`select count(*)::text as n from ai_tasks where owner_key = $1`, [owner]);
  if (Number(goals[0]?.n ?? 0) > 0) {
    await markMilestone(owner, "goal", "world");
    await markMilestone(owner, "contribution", "world");
  }
  const visions = await sql<{ n: string }>(
    `select (
        (select count(*) from visions where owner_key = $1) +
        (select count(*) from vision_supports where owner_key = $1)
      )::text as n`,
    [owner],
  );
  if (Number(visions[0]?.n ?? 0) > 0) await markMilestone(owner, "vision", "world");
}

function milestoneViews(levelId: LevelId, checked: string[]): MilestoneView[] {
  const reached = ["explorer", "builder", "steward"].indexOf(levelId);
  return MILESTONES.filter((item) => ["explorer", "builder", "steward"].indexOf(item.levelId) <= Math.max(reached, 0) || item.levelId === nextLevel(levelId)).map(
    (item) => ({
      id: item.id,
      label: item.label,
      levelId: item.levelId,
      checked: checked.includes(item.id),
      mentorConfirms: item.mentorConfirms,
    }),
  );
}

async function listMembers(signedOut: boolean, viewerId: string | null): Promise<WorldMember[]> {
  const rows = await sql<StateRow & { owner_key: string }>(
    `select owner_key, ${STATE_COLUMNS} from player_state where avatar_name is not null and hidden = false`,
  );
  const members: WorldMember[] = [];
  for (const row of rows) {
    const avatar = toAvatar(row);
    if (!avatar) continue;
    members.push({
      id: avatar.memberId,
      name: publicLegendName({
        signedOut,
        name: avatar.name,
        ai: row.player_kind === "ai",
        example: false,
        guest: Boolean(row.guest),
        mine: viewerId === avatar.memberId,
        optedIn: Boolean(row.public_display),
      }),
      regionId: avatar.regionId,
      regionName: avatar.regionName,
      lat: avatar.lat,
      lng: avatar.lng,
      stage: avatar.stage,
      levelId: avatar.levelId,
      points: avatar.points,
      mentorId: avatar.mentorId,
      example: false,
      ai: row.player_kind === "ai",
      guest: Boolean(row.guest),
    });
  }
  return members;
}

function exampleMembers(): WorldMember[] {
  return EXAMPLE_AVATARS.flatMap((avatar) => {
    const region = regionById(avatar.regionId);
    if (!region) return [];
    return [{
      id: avatar.id,
      name: avatar.name,
      regionId: region.id,
      regionName: region.name,
      lat: region.lat,
      lng: region.lng,
      stage: avatar.stage,
      levelId: "explorer" as const,
      points: avatar.points,
      mentorId: EXAMPLE_BONDS.find((bond) => bond.menteeId === avatar.id)?.mentorId ?? ONE_MENTOR_ID,
      example: true,
      ai: false,
    }];
  });
}

async function listVisions(owner: string | null): Promise<WorldVision[]> {
  const rows = await sql<{
    id: number | string;
    title: string;
    region_id: string;
    pillar: string;
    support: string | number;
    mine: boolean;
  }>(
    `select v.id, v.title, v.region_id, v.pillar,
            (select count(*) from vision_supports s where s.vision_id = v.id) as support,
            exists(select 1 from vision_supports s where s.vision_id = v.id and s.owner_key = $1) as mine
     from visions v
     order by support desc, v.created_at desc
     limit 24`,
    [owner ?? ""],
  );
  const real = rows.flatMap((row) => {
    const region = regionById(row.region_id);
    const pillar = PILLARS.find((item) => item.id === row.pillar);
    if (!region || !pillar) return [];
    return [{
      id: String(row.id),
      title: row.title,
      regionId: region.id,
      regionName: region.name,
      lat: region.lat,
      lng: region.lng,
      pillar: pillar.id,
      pillarLabel: pillar.label,
      support: Number(row.support),
      supportedByMe: row.mine,
      example: false,
    }];
  });
  const examples = EXAMPLE_VISIONS.flatMap((vision) => {
    const region = regionById(vision.regionId);
    const pillar = PILLARS.find((item) => item.id === vision.pillar);
    if (!region || !pillar) return [];
    return [{
      id: vision.id,
      title: vision.title,
      regionId: region.id,
      regionName: region.name,
      lat: region.lat,
      lng: region.lng,
      pillar: pillar.id,
      pillarLabel: pillar.label,
      support: vision.support,
      supportedByMe: false,
      example: true,
    }];
  });
  return [...real, ...examples].sort((a, b) => b.support - a.support);
}

async function mentorCatalog(signedOut: boolean, viewerId: string | null): Promise<MentorView[]> {
  const accounts = await sql<{
    mentor_id: string;
    credits_earned: number;
    upkeep_paid: number;
    surplus_to_fund: number;
    trust: number;
    mode: string;
    honest_contributions: number;
    charter_compliance: number;
    feedback: number;
  }>(`select mentor_id, credits_earned, upkeep_paid, surplus_to_fund, trust, mode, honest_contributions, charter_compliance, feedback from mentor_accounts`);
  const accountById = new Map(accounts.map((row) => [row.mentor_id, row]));

  const examples: MentorView[] = EXAMPLE_MENTORS.map((mentor) => {
    const account = accountById.get(mentor.id);
    const trust = account
      ? trustScore({
          honestContributions: account.honest_contributions,
          charterCompliance: account.charter_compliance,
          feedback: account.feedback,
        })
      : 0;
    const ai = mentor.kind === "ai";
    return {
      id: mentor.id,
      name: mentor.name,
      kind: mentor.kind,
      home: mentor.home,
      blurb: mentor.blurb,
      example: true,
      lat: mentor.lat,
      lng: mentor.lng,
      operatorName: mentor.operatorName,
      creditsEarned: account?.credits_earned ?? 0,
      upkeepPaid: account?.upkeep_paid ?? 0,
      surplusToFund: account?.surplus_to_fund ?? 0,
      earnPerMinute: ai ? MENTOR_OPERATOR_CREDITS_PER_MINUTE : 0,
      upkeepPerMinute: ai ? MENTOR_UPKEEP_CREDITS_PER_MINUTE : 0,
      selfSustaining: ai ? (account?.credits_earned ?? 0) >= (account?.upkeep_paid ?? 0) : true,
      freeToMembers: mentor.id === ONE_MENTOR_ID,
      operatorMode: ai ? resolveOperatorMode(trust, account?.mode ?? "assisted") : "human",
      operatorTrust: ai ? trust : 100,
    };
  });
  const rows = await sql<StateRow>(
    `select ${STATE_COLUMNS} from player_state
     where offers_mentor = true and avatar_name is not null and member_id is not null`,
  );
  const humans: MentorView[] = [];
  for (const row of rows) {
    const avatar = toAvatar(row);
    if (!avatar) continue;
    humans.push({
      id: avatar.memberId,
      name: publicMentorName({
        signedOut,
        name: avatar.name,
        kind: "human",
        example: false,
        mine: viewerId === avatar.memberId,
        optedIn: Boolean(row.public_display),
      }),
      kind: "human",
      home: avatar.regionName,
      blurb: "A member who offered to guide others.",
      example: false,
      lat: avatar.lat,
      lng: avatar.lng,
      operatorName: null,
      creditsEarned: 0,
      upkeepPaid: 0,
      surplusToFund: 0,
      earnPerMinute: 0,
      upkeepPerMinute: 0,
      selfSustaining: true,
      freeToMembers: false,
      operatorMode: "human",
      operatorTrust: 100,
    });
  }
  return [...examples, ...humans];
}

function bondsFor(members: WorldMember[], mentors: MentorView[], viewer: PlayerAvatar | null): BondView[] {
  const bonds: BondView[] = [];
  for (const bond of EXAMPLE_BONDS) {
    const mentor = mentors.find((item) => item.id === bond.mentorId);
    const region = regionById(bond.menteeRegionId);
    if (!mentor || !region) continue;
    bonds.push({
      mentorId: mentor.id,
      mentorName: mentor.name,
      menteeId: bond.menteeId,
      menteeName: bond.menteeName,
      fromLat: mentor.lat,
      fromLng: mentor.lng,
      toLat: region.lat,
      toLng: region.lng,
      example: true,
    });
  }
  const mentees = viewer ? [...members.filter((member) => member.id !== viewer.memberId), {
    id: viewer.memberId,
    name: viewer.name,
    lat: viewer.lat,
    lng: viewer.lng,
    mentorId: viewer.mentorId,
  }] : members;
  for (const member of mentees) {
    const mentor = mentors.find((item) => item.id === member.mentorId);
    if (!mentor) continue;
    bonds.push({
      mentorId: mentor.id,
      mentorName: mentor.name,
      menteeId: member.id,
      menteeName: member.name,
      fromLat: mentor.lat,
      fromLng: mentor.lng,
      toLat: member.lat,
      toLng: member.lng,
      example: false,
    });
  }
  return bonds;
}

async function charactersFor(viewer: PlayerAvatar | null, signedOut: boolean): Promise<CharacterView[]> {
  const examples: CharacterView[] = EXAMPLE_CHARACTERS.flatMap((character) => {
    const region = regionById(character.regionId);
    if (!region) return [];
    return [{
      ...character,
      mine: false,
      lat: region.lat,
      lng: region.lng,
      regionName: region.name,
    }];
  });
  const rows = await sql<StateRow>(
    `select ${STATE_COLUMNS} from player_state where character_name is not null and hidden = false`,
  );
  const grown: CharacterView[] = [];
  for (const row of rows) {
    if (!row.character_name || !row.member_id) continue;
    const role = row.character_role || contributionById(row.contribution ?? "")?.label || "Helping others";
    const region = regionById(row.region_id ?? "") ?? regionById("koh-phangan");
    if (!region) continue;
    grown.push({
      id: row.member_id,
      name: publicLegendName({
        signedOut,
        name: row.character_name,
        ai: row.player_kind === "ai",
        example: false,
        guest: Boolean(row.guest),
        mine: viewer?.memberId === row.member_id,
        optedIn: Boolean(row.public_display),
      }),
      role,
      level: characterLevel(row.membership_level, row.points),
      story: `${row.player_kind === "ai" ? "AI player. " : ""}${characterStory({
        name: publicLegendName({
          signedOut,
          name: row.character_name,
          ai: row.player_kind === "ai",
          example: false,
          guest: Boolean(row.guest),
          mine: viewer?.memberId === row.member_id,
          optedIn: Boolean(row.public_display),
        }),
        role,
        levelId: row.membership_level,
        points: row.points,
      })}`,
      home: AI_CHARACTER_HOME,
      example: false,
      mine: viewer?.memberId === row.member_id,
      guest: Boolean(row.guest),
      lat: region.lat,
      lng: region.lng,
      regionName: region.name,
    });
  }
  return [...grown, ...examples];
}

export async function loadWorld(owner: string | null, catchUp: boolean, walkInCode = ""): Promise<WorldSnapshot> {
  const { ensureOwnerClaim } = await import("./ownerClaim");
  await ensureOwnerClaim();
  const { ensureWayfinder, wayfinderSnapshot } = await import("./wayfinder");
  await ensureWayfinder();
  const wayfinder = await wayfinderSnapshot();
  let row: StateRow | null = null;
  let earned: WorldSnapshot["earnedWhileAway"] = null;
  await advanceMentorOperators();
  await tendParcelsIfDue();
  if (owner) {
    const advanced = catchUp ? await advancePlayer(owner, true) : { row: await ensurePlayer(owner), earned: null };
    row = advanced.row;
    earned = advanced.earned;
    await syncFacts(owner, row);
    row = await ensurePlayer(owner);
  }

  const mentorIds = owner ? await mentorIdsFor(owner) : [];
  const avatar = row ? toAvatar(row, mentorIds) : null;
  const checked = owner ? await checkedIds(owner) : [];
  const signedOut = viewerIsSignedOut(owner);
  const members = await listMembers(signedOut, avatar?.memberId ?? null);
  const mentors = await mentorCatalog(signedOut, avatar?.memberId ?? null);
  const visions = await listVisions(owner);
  const fundRows = await sql<{ points: number; credits: number; operator_points: number }>(
    `select points, credits, operator_points from world_fund where id = 'world'`,
  );
  const events = await sql<{ summary: string; example: boolean }>(
    `select summary, example from world_events order by created_at desc, id desc limit 12`,
  );
  const operatorLog = owner
    ? await sql<{ summary: string; to_operator: number; to_fund: number }>(
        `select summary, to_operator, to_fund from operator_log where owner_key = $1 order by created_at desc limit 8`,
        [owner],
      )
    : [];
  const playing = await sql<{ membership_level: string; play_for_me: boolean }>(
    `select membership_level, play_for_me from player_state where avatar_name is not null`,
  );

  const mentees = [];
  if (owner && avatar) {
    const rows = await sql<StateRow & { owner_key: string }>(
      `select owner_key, ${STATE_COLUMNS} from player_state
       where mentor_id = $1 and avatar_name is not null and owner_key <> $2`,
      [avatar.memberId, owner],
    );
    for (const mentee of rows) {
      const view = toAvatar(mentee);
      if (!view) continue;
      mentees.push({
        id: view.memberId,
        name: publicLegendName({
          signedOut,
          name: view.name,
          ai: mentee.player_kind === "ai",
          example: false,
          guest: Boolean(mentee.guest),
          mine: false,
          optedIn: Boolean(mentee.public_display),
        }),
        levelId: view.levelId,
        milestones: milestoneViews(view.levelId, await checkedIds(mentee.owner_key)),
      });
    }
  }

  const realPoints = members.reduce((sum, member) => sum + member.points, 0);
  const visionSupport = visions.filter((vision) => !vision.example).reduce((sum, vision) => sum + vision.support, 0);
  const levelId = avatar?.levelId ?? "explorer";
  const yieldNow = workYield(60, levelId, avatar?.operatorOn ?? false);

  return {
    illustrative: true,
    wayfinder,
    signedIn: owner !== null && !owner.startsWith("guest:"),
    guest: Boolean(owner?.startsWith("guest:")),
    publicDisplay: Boolean(row?.public_display),
    localFallback: false,
    introSeen: row?.intro_seen ?? false,
    agreedAt: row?.agreed_at ? new Date(row.agreed_at).toISOString() : null,
    characterName: row?.character_name ?? null,
    characterRole: row?.character_role ?? null,
    avatar,
    history: owner ? await readHistory(owner) : [],
    earnedWhileAway: earned,
    fund: {
      points: fundRows[0]?.points ?? 0,
      credits: fundRows[0]?.credits ?? 0,
      operatorPoints: fundRows[0]?.operator_points ?? 0,
    },
    oneMentor: (() => {
      const mentor = mentors.find((item) => item.id === ONE_MENTOR_ID);
      return {
        selfFunding: mentor?.selfSustaining ?? true,
        freeToMembers: true,
        creditsEarned: mentor?.creditsEarned ?? 0,
        upkeepPaid: mentor?.upkeepPaid ?? 0,
        surplusToFund: mentor?.surplusToFund ?? 0,
        earnPerMinute: MENTOR_OPERATOR_CREDITS_PER_MINUTE,
        upkeepPerMinute: MENTOR_UPKEEP_CREDITS_PER_MINUTE,
      };
    })(),
    drones: await listDrones(owner),
    droneActions: await listDroneActions(owner),
    memberOperator: row?.avatar_name
      ? {
          name: "Example operator",
          mode: resolveOperatorMode(memberTrust(row), row.operator_mode),
          trust: memberTrust(row),
          honestContributions: row.honest_contributions,
          charterCompliance: row.agreed_at ? 90 : 20,
          feedback: row.operator_feedback,
          allowedModes: allowedOperatorModes(memberTrust(row)),
        }
      : null,
    sustainability: await (async () => {
      const meter = sustainability(playing.map((item) => ({ levelId: item.membership_level, playForMe: item.play_for_me })));
      const parcels = await parcelMeter();
      const earnPerMinute = meter.earnPerMinute + parcels.earn;
      const upkeepPerMinute = meter.upkeepPerMinute + parcels.upkeep;
      const ratio = upkeepPerMinute === 0 ? 1 : earnPerMinute / upkeepPerMinute;
      return { ...meter, earnPerMinute, upkeepPerMinute, ratio, sustainable: ratio >= 1 };
    })(),
    crossover: {
      earnPerMinute: Math.round(POINTS_PER_SECOND * 60),
      upkeepPerMinute: yieldNow.crossoverPerMinute,
      coversUpkeep: yieldNow.coversUpkeep,
    },
    members: [...members, ...exampleMembers()],
    visions,
    mentors,
    bonds: bondsFor(members, mentors, avatar),
    milestones: row?.agreed_at ? milestoneViews(avatar?.levelId ?? "explorer", checked) : [],
    characters: await charactersFor(avatar, signedOut),
    mentees,
    operatorLog: operatorLog.map((item) => ({
      summary: item.summary,
      toOperator: item.to_operator,
      toFund: item.to_fund,
    })),
    events: events.map((item) => ({
      summary: signedOut && !item.example ? "A Legend acted in the shared world." : item.summary,
      example: item.example,
    })),
    realMembers: members.length,
    visionSupport,
    realPoints,
    ...(await worldExtras(owner, row, walkInCode)),
  };
}

function consentOf(row: StateRow | null): ConsentScope {
  if (!row) return DEFAULT_CONSENT;
  return {
    mentorGuide: row.consent_mentor,
    operatorAct: row.consent_operator,
    droneObserve: row.consent_drone,
    autonomous: row.consent_autonomous,
    missions: row.consent_missions,
  };
}

async function worldExtras(owner: string | null, row: StateRow | null, walkInCode = "") {
  await runHeartbeatIfDue();
  const glowRows = await sql<{ region_id: string; glow: number }>(`select region_id, glow from region_glow`);
  const glowByRegion = Object.fromEntries(glowRows.map((item) => [item.region_id, item.glow]));
  const needs = regionNeeds(REGIONS, glowByRegion).map((need) => {
    const region = regionById(need.regionId);
    return { ...need, lat: region?.lat ?? 0, lng: region?.lng ?? 0 };
  });
  const missionRows = await sql<{
    id: string;
    goal: string;
    region_id: string;
    pillar: string;
    credit_reward: number;
    status: string;
    example: boolean;
  }>(`select id, goal, region_id, pillar, credit_reward, status, example from missions order by created_at desc limit 12`);
  const missions = missionRows.flatMap((mission) => {
    const region = regionById(mission.region_id);
    const pillar = PILLARS.find((item) => item.id === mission.pillar);
    if (!region || !pillar) return [];
    return [{
      id: mission.id,
      goal: mission.goal,
      regionId: region.id,
      regionName: region.name,
      pillar: pillar.id,
      pillarLabel: pillar.label,
      creditReward: mission.credit_reward,
      status: mission.status,
      example: mission.example,
    }];
  });
  const done = missions.filter((mission) => mission.status === "completed").length;
  const open = missions.filter((mission) => mission.status !== "completed").length;
  const score = optimizationScore(needs, done, open);
  const history = await sql<{ score: number }>(`select score from optimization_history order by created_at desc limit 12`);
  const beat = await sql<{ paused: boolean; last_tick_at: string | Date | null; last_summary: string }>(
    `select paused, last_tick_at, last_summary from world_heartbeat where id = 'world'`,
  );
  const newsRows = await sql<{ edition_date: string; headline: string; body: string; example: boolean }>(
    `select edition_date, headline, body, example from news_editions order by created_at desc limit 1`,
  );
  let news: WorldSnapshot["news"] = null;
  if (newsRows[0]) {
    try {
      news = JSON.parse(newsRows[0].body) as WorldSnapshot["news"];
    } catch {
      news = null;
    }
  }
  const log = await sql<{ id: number | string; summary: string; reverted: boolean }>(
    `select id, summary, reverted from heartbeat_log order by created_at desc limit 12`,
  );
  return {
    consent: consentOf(row),
    missions,
    needs: needs.slice(0, 8),
    optimization: { score, history: history.map((item) => item.score).reverse() },
    heartbeat: {
      paused: beat[0]?.paused ?? false,
      lastTickAt: beat[0]?.last_tick_at ? new Date(beat[0].last_tick_at).toISOString() : null,
      summary: beat[0]?.last_summary ?? "",
      on: !(beat[0]?.paused ?? false),
    },
    news,
    narration: [...(await legendNarration(news?.headline, missions)), ...(await parcelNarration())],
    parcels: await (async () => {
      const moments = await listJoyMoments(owner);
      const lift = await joyLiftFor(moments);
      return (await listParcels(owner)).map((parcel) => ({
        ...parcel,
        enhancement: Math.min(100, parcel.enhancement + lift),
      }));
    })(),
    heartbeatLog: log.map((item) => ({ id: Number(item.id), summary: item.summary, reverted: item.reverted })),
    canControlWorld: owner ? await canControlWorld(owner) : false,
    worldOwner: owner ? await isClaimedOwner(owner) : false,
    pauseNewJoins: await joinsPaused(),
    moderationLegends: owner && (await canControlWorld(owner)) ? await listModerationLegends() : [],
    controlLog: await listWorldControls(owner),
    ...(await attachLegendWorld(owner, row, walkInCode)),
  };
}

async function legendNarration(
  headline: string | undefined,
  missions: { regionName: string; pillarLabel: string }[],
) {
  const extras = await legendExtras(null, null, true);
  const principleLine = extras.resonanceThreads[0]
    ? narrateLegendPrincipleLine(extras.resonanceThreads.find((thread) => thread.personName === "Maya") ?? extras.resonanceThreads[0])
    : "The Etheric Realm is quiet, and the Legends are listening.";
  const spreadLine = extras.spreadLines[0]?.label ?? "A Legend's Invitation is ready for a member to share.";
  const descent = extras.principleInvites[0]
    ? narrateLegendDescent(extras.principleInvites[0].legendName, extras.principleInvites[0].regionName, extras.principleInvites[0].principle.toLowerCase())
    : "The Legend of Rumi descended to Konya to host a poetry circle.";
  return [
    headline ?? "Enhanced Earth is listening for the next brightening.",
    descent,
    principleLine,
    spreadLine,
    ...missions.slice(0, 2).map((mission) => narrateMission(mission.regionName, "A character", mission.pillarLabel)),
  ];
}

function narrateLegendPrincipleLine(thread: { personName: string; principle: string; legendName: string; regionName: string }) {
  const work = thread.personName === "Maya" ? "lit a new classroom" : "carried the principle into the day";
  return `Through ${thread.personName} in ${thread.regionName}, the ${thread.legendName}'s principle of ${thread.principle.toLowerCase()} ${work}.`;
}

async function attachLegendWorld(owner: string | null, row: StateRow | null, walkInCode = "") {
  const extras = await legendExtras(owner, row ? {
    regionId: row.region_id,
    contribution: row.contribution,
    avatarName: row.avatar_name,
    legendGuide: row.legend_guide,
    legendName: row.legend_name,
  } : null, viewerIsSignedOut(owner));
  const ghosts = await listGhosts();
  return {
    legendGuide: extras.legendGuide,
    legendName: extras.legendName ?? row?.legend_name ?? null,
    storyArc: storyArcFrom({
      legendName: extras.legendName ?? row?.legend_name ?? null,
      history: owner ? await readHistory(owner) : [],
      decisions: extras.covenant?.decisions ?? [],
      covenantStatus: extras.covenant?.status ?? null,
    }),
    principleInvites: extras.principleInvites,
    resonanceThreads: extras.resonanceThreads,
    spreads: extras.spreads,
    spreadLines: extras.spreadLines,
    covenant: extras.covenant,
    sunheartExample: extras.sunheartExample,
    legendAsks: extras.legendAsks,
    legendDecisions: extras.legendDecisions,
    decisionScope: extras.decisionScope,
    ghosts: ghosts.map((ghost) => ({
      ...ghost,
      resonance: extras.resonanceByLegend.get(ghost.id) ?? ghost.resonance,
      principles: LEGENDS.find((legend) => legend.id === ghost.id)?.principles ?? [],
      resonanceMap: resonanceMapFor(ghost.id, extras.resonanceRows),
    })),
    ...(await attachAdoptionWorld(owner, row)),
    builders: await buildersWorld(owner, viewerIsSignedOut(owner)),
    founding: await foundingPlay(owner),
    ...(await firstPathSnapshot(owner)),
    hosts: await listHosts(owner, walkInCode),
    partnerHost: await partnerHostFor(owner),
    ...(await (async () => {
      const joyMoments = await listJoyMoments(owner);
      return { joyMoments, joyLift: await joyLiftFor(joyMoments) };
    })()),
  };
}

async function attachAdoptionWorld(owner: string | null, row: StateRow | null) {
  await seedExampleAdoption();
  if (owner && row?.avatar_name && row.player_kind !== "ai") {
    await offerExampleAdoption(owner);
  }
  const human = !owner || row?.player_kind !== "ai";
  return {
    adoptions: await listAdoptions(owner),
    aiPlayers: await listAiPlayers(),
    aiTokens: owner && human ? await listAiTokens(owner) : [],
    aiActions: owner && human ? await listAiActions(owner) : [],
    issuedToken: null as string | null,
    supportFlow: await (async () => {
      const flow = await supportFlowFor(owner);
      return { received: flow.received + (await parcelSupportFor(owner)), given: flow.given };
    })(),
  };
}

async function seedGhosts() {
  const existing = await sql<{ id: string }>(`select id from ghosts limit 1`);
  if (existing[0]) return;
  for (const legend of LEGENDS) {
    await sql(
      `insert into ghosts (id, kind, inspired_by, name, region_id, role, focus, credits, points)
       values ($1, 'legend', $2, $3, $4, $5, $6, 8, 12)`,
      [legend.id, legend.inspiredBy, legend.name, legend.regionId, legend.role, legend.focus],
    );
  }
  for (const character of EXAMPLE_CHARACTERS) {
    await sql(
      `insert into ghosts (id, kind, inspired_by, name, region_id, role, focus, credits, points)
       values ($1, 'ghost', null, $2, $3, $4, $5, 4, 6)`,
      [character.id, character.name, character.regionId, character.role, "a small act of care"],
    );
  }
}

async function listGhosts() {
  await seedGhosts();
  const rows = await sql<{
    id: string;
    kind: string;
    inspired_by: string | null;
    name: string;
    region_id: string;
    role: string;
    focus: string;
    credits: number;
    points: number;
    attached_owner: string | null;
    on_mission: boolean;
    resonance: number;
  }>(`select id, kind, inspired_by, name, region_id, role, focus, credits, points, attached_owner, on_mission, resonance from ghosts order by kind, name`);
  return rows.flatMap((row) => {
    const region = regionById(row.region_id);
    if (!region) return [];
    const legend = row.kind === "legend";
    return [{
      id: row.id,
      kind: legend ? "legend" as const : "ghost" as const,
      inspiredBy: row.inspired_by,
      name: row.name,
      label: legend
        ? `AI interpretation inspired by ${row.inspired_by}. Not the person.`
        : "Ghost of Enhanced Earth. No player attached.",
      regionId: region.id,
      regionName: region.name,
      lat: region.lat,
      lng: region.lng,
      role: row.role,
      focus: row.focus,
      credits: row.credits,
      points: row.points,
      attached: Boolean(row.attached_owner),
      onMission: row.on_mission,
      resonance: row.resonance ?? 0,
      principles: LEGENDS.find((legend) => legend.id === row.id)?.principles ?? [],
      resonanceMap: [],
    }];
  });
}

export async function adoptGhost(owner: string, ghostId: string) {
  const row = await ensurePlayer(owner);
  if (!row.agreed_at) throw new Error("need_agreement");
  if (row.character_name) throw new Error("character_exists");
  const ghosts = await sql<{
    id: string;
    name: string;
    role: string;
    credits: number;
    points: number;
    attached_owner: string | null;
    inspired_by: string | null;
    kind: string;
    region_id: string;
  }>(`select id, name, role, credits, points, attached_owner, inspired_by, kind, region_id from ghosts where id = $1`, [ghostId]);
  const ghost = ghosts[0];
  if (!ghost || ghost.attached_owner) throw new Error("invalid_choice");
  await addFund(ghost.points, 0, ghost.credits);
  await sql(
    `update ghosts set attached_owner = $2, adopted_at = now(), credits = 0, points = 0, on_mission = false where id = $1`,
    [ghostId, owner],
  );
  await sql(
    `update player_state set character_name = $2, character_role = $3, updated_at = now() where owner_key = $1`,
    [owner, ghost.name, ghost.role],
  );
  await markMilestone(owner, "character", "world");
  const inspired = ghost.kind === "legend" ? ` AI interpretation inspired by ${ghost.inspired_by}.` : "";
  await addHistory(
    owner,
    "ghost",
    `You adopted ${ghost.name}.${inspired} What it earned before you arrived went to the World Fund. You start fresh.`,
    0,
  );
  await recordHumanAdoption(owner, {
    id: ghost.id,
    name: ghost.name,
    kind: ghost.kind,
    regionId: ghost.region_id,
  });
}

export async function reportContribution(owner: string, contribution: string, note: string) {
  const row = await ensurePlayer(owner);
  if (!row.agreed_at) throw new Error("need_agreement");
  if (!row.avatar_name) throw new Error("no_avatar");
  const focus = contributionById(contribution);
  if (!focus) throw new Error("invalid_choice");
  const recent = await sql<{ n: string }>(
    `select count(*)::text as n from player_history
     where owner_key = $1 and kind = 'contribution-report' and created_at > now() - interval '1 hour'`,
    [owner],
  );
  if (Number(recent[0]?.n ?? 0) >= 6) throw new Error("invalid_choice");
  const earned = workYield(60, levelOf(row.membership_level), false);
  await sql(
    `update player_state
     set points = points + $2, credits = credits + $3, contribution = $4,
         honest_contributions = honest_contributions + 1, updated_at = now()
     where owner_key = $1`,
    [owner, earned.pointsNet, 2, contribution],
  );
  if (row.player_kind === "ai") await applyAiSurplusSupport(owner, earned.pointsEarned, earned.upkeepPaid);
  else await applyHumanUpkeepSupport(owner, earned.upkeepPaid);
  const who = row.player_kind === "ai" ? `AI · ${row.avatar_name}` : row.avatar_name;
  await addHistory(owner, "contribution-report", `${who} reported ${focus.label.toLowerCase()}: ${note}`, earned.pointsNet);
  await addEvent(who, "contribution", `${who} contributed ${focus.label.toLowerCase()}.`, earned.pointsNet);
}

export async function setConsent(owner: string, scope: ConsentScope) {
  await ensurePlayer(owner);
  await sql(
    `update player_state
     set consent_mentor = $2, consent_operator = $3, consent_drone = $4,
         consent_autonomous = $5, consent_missions = $6, updated_at = now()
     where owner_key = $1`,
    [owner, scope.mentorGuide, scope.operatorAct, scope.droneObserve, scope.autonomous, scope.missions],
  );
}

export async function exportMember(owner: string) {
  const row = await ensurePlayer(owner);
  return {
    illustrative: true,
    characterName: row.character_name,
    characterRole: row.character_role,
    avatarName: row.avatar_name,
    regionId: row.region_id,
    points: row.points,
    credits: row.credits,
    level: row.membership_level,
    history: await readHistory(owner),
    consent: consentOf(row),
  };
}

export async function leaveWorld(owner: string) {
  const packed = await exportMember(owner);
  await deleteMember(owner);
  return packed;
}

export async function deleteMember(owner: string) {
  const current = await sql<{ avatar_name: string | null }>(
    `select avatar_name from player_state where owner_key = $1`,
    [owner],
  );
  const avatarName = current[0]?.avatar_name ?? null;
  await clearJoyFor(owner);
  const tokens = await sql<{ id: string; owner_key: string }>(
    `select id, owner_key from ai_player_tokens where issued_by = $1`,
    [owner],
  );
  for (const token of tokens) {
    await sql(`update ai_player_tokens set revoked_at = coalesce(revoked_at, now()) where id = $1`, [token.id]);
    await sql(`delete from shared_record_seats where token_id = $1`, [token.id]);
    await sql(`delete from ai_action_log where token_id = $1`, [token.id]);
    await sql(`delete from ai_rate_windows where token_id = $1`, [token.id]);
    await sql(`delete from player_history where owner_key = $1`, [token.owner_key]);
    await sql(`delete from player_state where owner_key = $1`, [token.owner_key]);
  }
  await sql(`delete from ai_player_tokens where issued_by = $1`, [owner]);
  await sql(`delete from ai_issuer_rate where issued_by = $1`, [owner]);
  await sql(
    `delete from operator_actions
     where node_id in (select id from operator_nodes where owner_key = $1)`,
    [owner],
  );
  const keyed = [
    ["player_history", "owner_key"],
    ["mentor_checks", "mentee_key"],
    ["member_mentors", "owner_key"],
    ["ai_tasks", "owner_key"],
    ["vision_supports", "owner_key"],
    ["visions", "owner_key"],
    ["operator_log", "owner_key"],
    ["operator_nodes", "owner_key"],
    ["operator_notes", "owner_key"],
    ["host_joins", "owner_key"],
    ["joy_joins", "owner_key"],
    ["joy_moments", "owner_key"],
    ["parcel_shares", "owner_key"],
    ["mechanic_supports", "owner_key"],
    ["mechanic_proposals", "owner_key"],
    ["mechanic_play", "owner_key"],
    ["shared_mechanic", "owner_key"],
    ["hall_of_builders", "owner_key"],
    ["legend_principle_invites", "owner_key"],
    ["legend_resonance", "owner_key"],
    ["legend_spreads", "inviter_key"],
    ["legacy_covenants", "owner_key"],
    ["legend_asks", "owner_key"],
    ["legend_decision_scopes", "owner_key"],
    ["legend_decisions", "owner_key"],
    ["builder_talk", "owner_key"],
    ["builder_talk_rate", "owner_key"],
    ["wayfinder_guides", "owner_key"],
    ["world_control_log", "actor_key"],
    ["world_owner_log", "actor_key"],
    ["state_action_rate", "actor_key"],
    ["guest_issues", "guest_key"],
  ] as const;
  for (const [table, column] of keyed) {
    await sql(`delete from ${table} where ${column} = $1`, [owner]);
  }
  await sql(`delete from adoptions where human_owner = $1 or ai_owner = $1`, [owner]);
  await sql(`update host_locations set proposed_by = null where proposed_by = $1`, [owner]);
  await sql(`update ghosts set attached_owner = null, adopted_at = null where attached_owner = $1`, [owner]);
  await sql(`update real_quest_completions set credited_owner = null where credited_owner = $1`, [owner]);
  if (avatarName) {
    await sql(`delete from world_events where avatar_name = $1 and example = false`, [avatarName]);
  }
  await sql(
    `update player_state set
       intro_seen = false, avatar_name = null, region_id = null, contribution = null,
       stage = 'Moment', points = 0, credits = 0, play_for_me = false,
       character_name = null, character_role = null, member_id = null, mentor_id = 'one-mentor',
       offers_mentor = false, operator_choice = false, agreed_at = null, membership_level = 'explorer',
       operator_on = false, upkeep_paid = 0, operator_mode = 'human', operator_feedback = 50,
       honest_contributions = 0, consent_mentor = true, consent_operator = false, consent_drone = true,
       consent_autonomous = false, consent_missions = true, left_world = true,
       legend_guide = null, invited_by_code = null, legend_name = null, player_kind = 'human',
       guild_role = null, builder_badge = false, founding_five = false, first_path_done = false,
       builder_invite = null, first_mission = null, adopted_founder = null,
       host_id = null, spawn_lat = null, spawn_lng = null, partner_host = false,
       guest = false, hidden = false, claimed_at = null, host_name_public = false, public_display = false,
       deleted_at = now(), updated_at = now()
     where owner_key = $1`,
    [owner],
  );
}

export async function setHeartbeatPaused(owner: string, kind: string, paused: boolean) {
  await assertCanControlWorld(owner, kind);
  const beat = await sql<{ paused: boolean }>(`select paused from world_heartbeat where id = 'world'`);
  const wasPaused = beat[0]?.paused ?? false;
  if (wasPaused === paused) return;
  await assertControlRate(owner, "heartbeat-pause");
  await sql(`update world_heartbeat set paused = $1 where id = 'world'`, [paused]);
  await logWorldControl(owner, "heartbeat-pause", wasPaused ? "paused" : "on", paused ? "paused" : "on");
}

export async function acceptMission(owner: string, missionId: string) {
  const row = await ensurePlayer(owner);
  if (!row.avatar_name) throw new Error("no_avatar");
  if (!row.consent_missions) throw new Error("no_consent");
  const missions = await sql<{ id: string; region_id: string; credit_reward: number; status: string; goal: string }>(
    `select id, region_id, credit_reward, status, goal from missions where id = $1`,
    [missionId],
  );
  const mission = missions[0];
  if (!mission || mission.status === "completed") throw new Error("invalid_choice");
  await sql(`update missions set status = 'completed' where id = $1`, [missionId]);
  await sql(
    `insert into region_glow (region_id, glow) values ($1, 24)
     on conflict (region_id) do update set glow = region_glow.glow + 24`,
    [mission.region_id],
  );
  await sql(`update player_state set credits = credits + $2, updated_at = now() where owner_key = $1`, [
    owner,
    mission.credit_reward,
  ]);
  const region = regionById(mission.region_id);
  await addHistory(owner, "mission", `You accepted and completed: ${mission.goal}. ${mission.credit_reward} illustrative credits went toward upkeep.`, mission.credit_reward);
  await addEvent(row.avatar_name, "mission", narrateMission(region?.name ?? "a region", row.character_name ?? row.avatar_name, "shared"), mission.credit_reward);
}

export async function revertHeartbeat(owner: string, kind: string, logId: number) {
  await assertCanControlWorld(owner, kind);
  await assertControlRate(owner, "heartbeat-revert");
  const rows = await sql<{ reverted: boolean }>(`select reverted from heartbeat_log where id = $1`, [logId]);
  if (!rows[0] || rows[0].reverted) throw new Error("invalid_choice");
  await sql(`update heartbeat_log set reverted = true where id = $1`, [logId]);
  await logWorldControl(owner, "heartbeat-revert", "recorded", "reverted");
}

export async function runHeartbeatBy(owner: string, kind: string) {
  await assertCanControlWorld(owner, kind);
  await assertControlRate(owner, "heartbeat-run");
  const beat = await sql<{ paused: boolean }>(`select paused from world_heartbeat where id = 'world'`);
  await runHeartbeat();
  await logWorldControl(owner, "heartbeat-run", beat[0]?.paused ? "paused" : "on", "ran");
}

async function runHeartbeatIfDue() {
  const beat = await sql<{ paused: boolean; last_tick_at: string | Date | null }>(
    `select paused, last_tick_at from world_heartbeat where id = 'world'`,
  );
  const last = beat[0]?.last_tick_at ? new Date(beat[0].last_tick_at).getTime() : 0;
  if (beat[0]?.paused) return;
  if (last && Date.now() - last < HEARTBEAT_MS) return;
  await runHeartbeat();
}

export async function runHeartbeat() {
  const beat = await sql<{ paused: boolean }>(`select paused from world_heartbeat where id = 'world'`);
  const one = await sql<{ trust: number; mode: string; honest_contributions: number; charter_compliance: number; feedback: number }>(
    `select trust, mode, honest_contributions, charter_compliance, feedback from mentor_accounts where mentor_id = 'one-mentor'`,
  );
  const trust = one[0]
    ? trustScore({
        honestContributions: one[0].honest_contributions,
        charterCompliance: one[0].charter_compliance,
        feedback: one[0].feedback,
      })
    : 0;
  const mode = resolveOperatorMode(trust, one[0]?.mode ?? "assisted");
  const glowRows = await sql<{ region_id: string; glow: number }>(`select region_id, glow from region_glow`);
  const needs = regionNeeds(REGIONS, Object.fromEntries(glowRows.map((item) => [item.region_id, item.glow])));
  const open = await sql<{ n: string }>(`select count(*)::text as n from missions where status <> 'completed'`);
  const plan = heartbeatPlan({
    paused: beat[0]?.paused ?? false,
    trustedAutonomous: mode === "autonomous" || trust >= 70,
    consented: true,
    openMissions: Math.max(1, Number(open[0]?.n ?? 0)),
  });

  const issued = needs.slice(0, 3);
  for (const need of issued) {
    const invite = missionInvite(need, need.need > 0.7 ? "planet" : "flourishing");
    const id = `mission-${need.regionId}`;
    await sql(
      `insert into missions (id, goal, region_id, pillar, credit_reward, status, example)
       values ($1, $2, $3, $4, $5, 'invited', true)
       on conflict (id) do nothing`,
      [id, invite.goal, invite.regionId, invite.pillar, invite.creditReward],
    );
  }

  let changed = 0;
  if (plan.act) {
    const invited = await sql<{ id: string; region_id: string; credit_reward: number; goal: string }>(
      `select id, region_id, credit_reward, goal from missions where status = 'invited' and example = true limit $1`,
      [plan.cap],
    );
    for (const mission of invited) {
      await sql(`update missions set status = 'completed' where id = $1`, [mission.id]);
      await sql(
        `insert into region_glow (region_id, glow) values ($1, 18)
         on conflict (region_id) do update set glow = region_glow.glow + 18`,
        [mission.region_id],
      );
      await addFund(0, 0, Math.max(1, mission.credit_reward - 2));
      changed += 1;
    }
  }

  const doneRows = await sql<{ n: string }>(`select count(*)::text as n from missions where status = 'completed'`);
  const openRows = await sql<{ n: string }>(`select count(*)::text as n from missions where status <> 'completed'`);
  const glowAfter = await sql<{ region_id: string; glow: number }>(`select region_id, glow from region_glow`);
  const score = optimizationScore(
    regionNeeds(REGIONS, Object.fromEntries(glowAfter.map((item) => [item.region_id, item.glow]))),
    Number(doneRows[0]?.n ?? 0),
    Number(openRows[0]?.n ?? 0),
  );
  await sql(`insert into optimization_history (score) values ($1)`, [score]);
  const rising = needs.slice(0, 3).map((need) => need.name);
  const edition = {
    date: new Date().toISOString().slice(0, 10),
    headline: newsHeadline(rising[0] ?? "The shared world", score),
    missions: issued.map((need) => missionInvite(need, "planet").goal),
    rising,
    spotlight: "ONE Mentor · example spotlight",
    trend: [Math.max(0, score - 6), Math.max(0, score - 3), score],
    example: true,
  };
  await sql(
    `insert into news_editions (edition_date, headline, body, example) values ($1, $2, $3, true)`,
    [edition.date, edition.headline, JSON.stringify(edition)],
  );
  if (plan.act) {
    const legend = LEGENDS[Math.floor(Date.now() / 60000) % LEGENDS.length];
    const region = regionById(legend.regionId);
    await sql(`update ghosts set on_mission = false where kind = 'legend' and attached_owner is null`);
    await sql(`update ghosts set on_mission = true, credits = credits + 3, points = points + 2 where id = $1 and attached_owner is null`, [legend.id]);
    await sql(`insert into heartbeat_log (summary) values ($1)`, [
      narrateLegendDescent(legend.name, region?.name.split(",")[0] ?? "its region", legend.focus),
    ]);
  }

  const summary = plan.act
    ? `Heartbeat completed ${changed} example missions, wrote the news edition, and set optimization to ${score}.`
    : `Heartbeat issued invitations and wrote the news edition. Autonomous work waited: ${plan.reason}.`;
  await sql(`insert into heartbeat_log (summary) values ($1)`, [summary]);
  await sql(
    `update world_heartbeat set last_tick_at = now(), optimization = $1, last_summary = $2 where id = 'world'`,
    [score, summary],
  );
}

export async function markIntroSeen(owner: string) {
  await ensurePlayer(owner);
  await sql(`update player_state set intro_seen = true, updated_at = now() where owner_key = $1`, [owner]);
}

export async function nameLegend(owner: string, legendName: string) {
  const row = await ensurePlayer(owner);
  if (!row.agreed_at) throw new Error("need_agreement");
  if (!publicTextAllowed(legendName)) throw new Error("invalid_choice");
  await sql(`update player_state set legend_name = $2, updated_at = now() where owner_key = $1`, [owner, legendName]);
  await addHistory(owner, "legend", `${legendName} is yours. The ONE Mentor will help you write its principles, mission, and voice.`, 0);
}

export async function agreeCharter(owner: string) {
  await assertJoinsOpen(owner);
  await ensurePlayer(owner);
  await sql(
    `update player_state set agreed_at = coalesce(agreed_at, now()), intro_seen = true, updated_at = now() where owner_key = $1`,
    [owner],
  );
  await markMilestone(owner, "charter", "world");
  await assignMentor(owner, ONE_MENTOR_ID);
  await markMilestone(owner, "mentor-assigned", "world");
  await addHistory(owner, "mentor", "The ONE Mentor is with you. First guidance: create your ONE AI Character.", 0);
}

export async function createCharacter(owner: string, name: string, role: string) {
  const row = await ensurePlayer(owner);
  if (!row.agreed_at) throw new Error("need_agreement");
  if (!publicTextAllowed(name) || !publicTextAllowed(role)) throw new Error("invalid_choice");
  if (row.character_name) throw new Error("character_exists");
  await sql(
    `update player_state set character_name = $2, character_role = $3, updated_at = now() where owner_key = $1`,
    [owner, name, role],
  );
  await markMilestone(owner, "character", "world");
  await creditMentor(ONE_MENTOR_ID, mentorBonusCredits("guidance"));
  await addHistory(owner, "character", `${name} began as your ONE AI Character. Home label: FullPotential.AI.`, 0);
}

export async function createAvatar(owner: string, name: string, regionId: string, contribution: string) {
  const row = await ensurePlayer(owner);
  if (!row.agreed_at) throw new Error("need_agreement");
  if (!row.character_name) throw new Error("need_character");
  if (row.avatar_name) throw new Error("avatar_exists");
  if (!publicTextAllowed(name)) throw new Error("invalid_choice");
  const region = regionById(regionId);
  const focus = contributionById(contribution);
  if (!region || !focus) throw new Error("invalid_choice");
  await sql(
    `update player_state
     set avatar_name = $2, region_id = $3, contribution = $4, stage = 'Moment',
         points = 0, credits = 0, play_for_me = false, intro_seen = true,
         membership_level = 'explorer', mentor_id = $5, last_tick_at = now(), updated_at = now()
     where owner_key = $1`,
    [owner, name, regionId, contribution, ONE_MENTOR_ID],
  );
  await markMilestone(owner, "avatar", "world");
  await addHistory(owner, "created", `${name} began a Moment in ${region.name}, offering ${focus.label.toLowerCase()}.`, 0);
  await addEvent(name, "created", `${name} placed an avatar in ${region.name}.`, 0);
  await sql(`update player_state set first_path_done = true, updated_at = now() where owner_key = $1`, [owner]);
  await awardFoundingFive(owner);
}

export async function updateAvatar(
  owner: string,
  patch: { regionId?: string; contribution?: string; playForMe?: boolean },
) {
  await advancePlayer(owner, false);
  const row = await ensurePlayer(owner);
  if (!row.avatar_name) throw new Error("no_avatar");
  const regionId = patch.regionId ?? row.region_id;
  const contribution = patch.contribution ?? row.contribution;
  const playForMe = patch.playForMe ?? row.play_for_me;
  if (!regionId || !contribution || !regionById(regionId) || !contributionById(contribution)) {
    throw new Error("invalid_choice");
  }
  await sql(
    `update player_state
     set region_id = $2, contribution = $3, play_for_me = $4,
         last_tick_at = case when $4 then now() else last_tick_at end,
         updated_at = now()
     where owner_key = $1`,
    [owner, regionId, contribution, playForMe],
  );
  if (patch.regionId && patch.regionId !== row.region_id) {
    await addHistory(owner, "region", `${row.avatar_name} moved home to ${regionById(patch.regionId)?.name}.`, 0);
  }
  if (patch.contribution && patch.contribution !== row.contribution) {
    await addHistory(owner, "contribution", `${row.avatar_name} turned toward ${contributionById(patch.contribution)?.label.toLowerCase()}.`, 0);
  }
  if (patch.playForMe !== undefined && patch.playForMe !== row.play_for_me) {
    await addHistory(
      owner,
      "play",
      patch.playForMe ? `Play-for-me is on. ${row.avatar_name} is working.` : `Play-for-me is paused.`,
      0,
    );
  }
}

export async function setOperator(owner: string, operatorOn: boolean) {
  await advancePlayer(owner, false);
  const row = await ensurePlayer(owner);
  if (!row.avatar_name) throw new Error("no_avatar");
  if (levelOf(row.membership_level) !== "steward") throw new Error("need_steward");
  await sql(
    `update player_state set operator_on = $2, operator_choice = true, updated_at = now() where owner_key = $1`,
    [owner, operatorOn],
  );
  await markMilestone(owner, "operator", "world");
  await addHistory(
    owner,
    "operator",
    operatorOn
      ? `${row.avatar_name} asked an example operator to run the avatar. Half the upkeep goes to the operator and half to the World Fund.`
      : `${row.avatar_name} is running the avatar without an operator.`,
    0,
  );
}

export async function submitGoal(owner: string, goal: string) {
  await advancePlayer(owner, false);
  const row = await ensurePlayer(owner);
  if (!row.avatar_name || !row.contribution) throw new Error("no_avatar");
  const focus = contributionById(row.contribution);
  const result = stubOutcome(goal, focus?.label ?? "the shared work");
  const nextPoints = row.points + result.points;
  await sql(`update player_state set points = $2, stage = $3, updated_at = now() where owner_key = $1`, [
    owner,
    nextPoints,
    stageForPoints(nextPoints),
  ]);
  await sql(
    `insert into ai_tasks (owner_key, goal, outcome, points_delta) values ($1, $2, $3, $4)`,
    [owner, result.goal, result.outcome, result.points],
  );
  await markMilestone(owner, "goal", "world");
  await markMilestone(owner, "contribution", "world");
  await sql(
    `update player_state set honest_contributions = honest_contributions + 1, updated_at = now() where owner_key = $1`,
    [owner],
  );
  await creditMentor(row.mentor_id || ONE_MENTOR_ID, mentorBonusCredits("contribution"));
  await addHistory(owner, "ai", result.outcome, result.points);
  await addEvent(row.avatar_name, "ai", `${row.avatar_name} logged a stub contribution.`, result.points);
  return result;
}

export async function pairMentor(owner: string, mentorId: string) {
  const row = await ensurePlayer(owner);
  if (!row.agreed_at) throw new Error("need_agreement");
  const mentors = await mentorCatalog(false, null);
  const mentor = mentors.find((item) => item.id === mentorId);
  if (!mentor) throw new Error("invalid_choice");
  if (mentor.id === row.member_id) throw new Error("invalid_choice");
  await assignMentor(owner, ONE_MENTOR_ID);
  await assignMentor(owner, mentor.id);
  await sql(`update player_state set mentor_id = $2, updated_at = now() where owner_key = $1`, [owner, mentor.id]);
  await addHistory(owner, "mentor", `${row.character_name ?? "You"} added ${mentor.name}. The ONE Mentor stays with you.`, 0);
}

export async function confirmWithMentor(owner: string) {
  const row = await ensurePlayer(owner);
  if (!row.agreed_at) throw new Error("need_agreement");
  await syncFacts(owner, row);
  const checked = await checkedIds(owner);
  const levelId = levelOf(row.membership_level);
  const pending = milestonesFor(levelId).filter((item) => item.mentorConfirms && !checked.includes(item.id));
  const factsReady = milestonesFor(levelId)
    .filter((item) => !item.mentorConfirms)
    .every((item) => checked.includes(item.id));
  if (!factsReady) throw new Error("path_open");
  const { selfConfirmAllowed } = await import("./reviewRules");
  if (pending.some((item) => !selfConfirmAllowed(levelId, item.id))) throw new Error("need_final_confirm");
  const mentor = mentorById(row.mentor_id);
  const stub = !mentor || mentor.kind === "ai" || mentor.example;
  for (const item of pending) {
    await markMilestone(owner, item.id, stub ? "stub-mentor" : "mentor");
  }
  await addHistory(
    owner,
    "mentor",
    stub
      ? `Stub mentor check: ${mentor?.name ?? "ONE Mentor"} confirmed the open milestones with you. No real AI was called.`
      : `${mentor?.name ?? "Your mentor"} confirmed the open milestones with you.`,
    0,
  );
}

export async function confirmFinalStep(actor: string, memberId: string) {
  const { mayConfirmFinalStep } = await import("./reviewRules");
  const { canControlWorld } = await import("./worldControls");
  const actorRow = await ensurePlayer(actor);
  const members = await sql<{ owner_key: string }>(
    `select owner_key from player_state where member_id = $1`,
    [memberId],
  );
  const memberKey = members[0]?.owner_key;
  if (!memberKey) throw new Error("invalid_choice");
  const allowed = mayConfirmFinalStep({
    actorIsOwner: await canControlWorld(actor),
    actorLevel: actorRow.membership_level,
    actorKey: actor,
    memberKey,
  });
  if (!allowed) throw new Error("need_final_confirm");
  const row = await ensurePlayer(memberKey);
  await syncFacts(memberKey, row);
  const checked = await checkedIds(memberKey);
  const levelId = levelOf(row.membership_level);
  const pending = milestonesFor(levelId).filter((item) => item.mentorConfirms && !checked.includes(item.id));
  const factsReady = milestonesFor(levelId)
    .filter((item) => !item.mentorConfirms)
    .every((item) => checked.includes(item.id));
  if (!factsReady || pending.length === 0) throw new Error("path_open");
  for (const item of pending) await markMilestone(memberKey, item.id, "steward");
  await addHistory(memberKey, "mentor", "A Steward or the app owner confirmed the final step.", 0);
}

export async function checkMentee(owner: string, menteeId: string, milestoneId: string) {
  const mentor = await ensurePlayer(owner);
  if (!mentor.member_id || !mentor.offers_mentor) throw new Error("need_mentor");
  const rows = await sql<StateRow & { owner_key: string }>(
    `select owner_key, ${STATE_COLUMNS} from player_state where member_id = $1`,
    [menteeId],
  );
  const mentee = rows[0];
  if (!mentee || mentee.mentor_id !== mentor.member_id) throw new Error("invalid_choice");
  const milestone = MILESTONES.find((item) => item.id === milestoneId && item.mentorConfirms);
  if (!milestone) throw new Error("invalid_choice");
  const { selfConfirmAllowed } = await import("./reviewRules");
  if (!selfConfirmAllowed(milestone.levelId, milestone.id) && (mentor.membership_level !== "steward" || mentee.owner_key === owner)) {
    throw new Error("need_final_confirm");
  }
  await markMilestone(mentee.owner_key, milestone.id, "mentor");
}

export async function offerMentor(owner: string, offers: boolean) {
  const row = await ensurePlayer(owner);
  if (!row.avatar_name) throw new Error("no_avatar");
  if (levelOf(row.membership_level) === "explorer") throw new Error("need_builder");
  await sql(`update player_state set offers_mentor = $2, updated_at = now() where owner_key = $1`, [owner, offers]);
  if (offers) await markMilestone(owner, "guide", "world");
}

export async function levelUp(owner: string) {
  await advancePlayer(owner, false);
  const row = await ensurePlayer(owner);
  if (!row.avatar_name) throw new Error("no_avatar");
  await syncFacts(owner, row);
  const levelId = levelOf(row.membership_level);
  const checked = await checkedIds(owner);
  if (!pathComplete(levelId, checked)) throw new Error("path_open");
  const reached = nextLevel(levelId);
  if (!reached) throw new Error("path_complete");
  await sql(`update player_state set membership_level = $2, updated_at = now() where owner_key = $1`, [owner, reached]);
  const reward = mentorReward(reached);
  const mentor = mentorById(row.mentor_id);
  if (mentor) {
    await addFund(reward.points, 0);
    await sql(
      `insert into mentor_rewards (mentor_id, mentee_name, reached_level, mentor_points, fund_points, example)
       values ($1, $2, $3, $4, $5, true)`,
      [mentor.id, row.avatar_name, reached, reward.toMentor, reward.toFund],
    );
  } else {
    const mentors = await sql<StateRow & { owner_key: string }>(
      `select owner_key, ${STATE_COLUMNS} from player_state where member_id = $1`,
      [row.mentor_id],
    );
    const human = mentors[0];
    if (human) {
      await sql(`update player_state set points = points + $2, updated_at = now() where owner_key = $1`, [
        human.owner_key,
        reward.toMentor,
      ]);
      await addFund(reward.toFund, 0);
      await addHistory(
        human.owner_key,
        "mentor",
        `${row.avatar_name} reached ${levelById(reached).label}. You earned ${reward.toMentor} illustrative points toward your upkeep, and ${reward.toFund} went to the World Fund.`,
        reward.toMentor,
      );
    } else {
      await addFund(reward.points, 0);
    }
    await sql(
      `insert into mentor_rewards (mentor_id, mentee_name, reached_level, mentor_points, fund_points, example)
       values ($1, $2, $3, $4, $5, false)`,
      [row.mentor_id, row.avatar_name, reached, reward.toMentor, reward.toFund],
    );
  }
  await addHistory(
    owner,
    "level",
    `${row.avatar_name} reached ${levelById(reached).label}. The mentor's points support upkeep and the World Fund.`,
    0,
  );
  await creditMentor(row.mentor_id || ONE_MENTOR_ID, mentorBonusCredits("level-up"));
  await addEvent(row.avatar_name, "level", `${row.avatar_name} reached ${levelById(reached).label}.`, reward.points);
}

export async function setOperatorMode(owner: string, mode: string) {
  const row = await ensurePlayer(owner);
  if (!row.avatar_name) throw new Error("no_avatar");
  if (levelOf(row.membership_level) !== "steward") throw new Error("need_steward");
  const trust = memberTrust(row);
  const resolved = resolveOperatorMode(trust, mode);
  if (mode !== "human" && resolved !== mode) throw new Error("trust_low");
  await sql(
    `update player_state set operator_mode = $2, operator_on = $3, operator_choice = true, updated_at = now() where owner_key = $1`,
    [owner, resolved, resolved !== "human"],
  );
  await markMilestone(owner, "operator", "world");
  await addHistory(owner, "operator", `Example operator mode is ${resolved}. Trust ${trust}. A human can always take over.`, 0);
}

export async function leaveFeedback(owner: string, score: number) {
  const row = await ensurePlayer(owner);
  if (!row.avatar_name) throw new Error("no_avatar");
  const feedback = Math.max(0, Math.min(100, Math.round(score)));
  await sql(`update player_state set operator_feedback = $2, updated_at = now() where owner_key = $1`, [owner, feedback]);
  const trust = memberTrust({ ...row, operator_feedback: feedback });
  const mode = resolveOperatorMode(trust, row.operator_mode);
  if (mode !== row.operator_mode) {
    await sql(`update player_state set operator_mode = $2, operator_on = $3, updated_at = now() where owner_key = $1`, [
      owner,
      mode,
      mode !== "human",
    ]);
  }
}

async function listDrones(owner: string | null) {
  await seedExampleDrones();
  const rows = await sql<{
    id: string;
    parent_id: string | null;
    name: string;
    depth: number;
    trust: number;
    mode: string;
    task: string;
    credits_earned: number;
    upkeep_paid: number;
    reverted: boolean;
    example: boolean;
  }>(
    `select id, parent_id, name, depth, trust, mode, task, credits_earned, upkeep_paid, reverted, example
     from operator_nodes
     where example = true or owner_key = $1
     order by depth, created_at`,
    [owner ?? ""],
  );
  return rows.map((row) => ({
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    depth: row.depth,
    trust: row.trust,
    mode: resolveOperatorMode(row.trust, row.mode),
    task: row.task,
    creditsEarned: row.credits_earned,
    upkeepPaid: row.upkeep_paid,
    reverted: row.reverted,
    example: row.example,
  }));
}

async function listDroneActions(owner: string | null) {
  const rows = await sql<{ id: number | string; node_id: string; summary: string; reverted: boolean }>(
    `select a.id, a.node_id, a.summary, a.reverted
     from operator_actions a
     join operator_nodes n on n.id = a.node_id
     where n.example = true or n.owner_key = $1
     order by a.created_at desc
     limit 16`,
    [owner ?? ""],
  );
  return rows.map((row) => ({
    id: Number(row.id),
    nodeId: row.node_id,
    summary: row.summary,
    reverted: row.reverted,
  }));
}

async function seedExampleDrones() {
  const existing = await sql<{ id: string }>(`select id from operator_nodes where id = 'ex-operator'`);
  if (existing[0]) return;
  const nodes = [
    ["ex-operator", null, "ONE Mentor operator", 0, 78, "assisted", "Keep the ONE Mentor moving"],
    ["ex-drone-guide", "ex-operator", "Guide drone", 1, 70, "assisted", "Walk a new member to their character"],
    ["ex-drone-note", "ex-drone-guide", "Note drone", 2, 62, "assisted", "Log an honest contribution"],
    ["ex-drone-shore", "ex-operator", "Shore drone", 1, 66, "assisted", "Tend a small piece of the world"],
  ] as const;
  for (const node of nodes) {
    const yielded = droneYield(node[3]);
    await sql(
      `insert into operator_nodes
        (id, parent_id, name, depth, trust, mode, task, credits_earned, upkeep_paid, example)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, true)`,
      [node[0], node[1], node[2], node[3], node[4], node[5], node[6], yielded.creditsEarned, yielded.upkeepPaid],
    );
    await sql(`insert into operator_actions (node_id, summary) values ($1, $2)`, [
      node[0],
      `${node[2]} logged: ${node[6]}. Illustrative, and revertible.`,
    ]);
  }
  await addFund(0, 0, 2);
}

export async function spawnDrone(owner: string, parentId: string, task: string) {
  const row = await ensurePlayer(owner);
  if (!row.avatar_name) throw new Error("no_avatar");
  const parents = await sql<{
    id: string;
    depth: number;
    trust: number;
    mode: string;
    owner_key: string | null;
    example: boolean;
  }>(`select id, depth, trust, mode, owner_key, example from operator_nodes where id = $1`, [parentId]);
  const parent = parents[0];
  if (!parent) throw new Error("invalid_choice");
  if (!parent.example && parent.owner_key !== owner) throw new Error("invalid_choice");
  const childTrust = Math.min(parent.trust, memberTrust(row));
  if (!canSpawnDrone({ depth: parent.depth, trust: parent.trust, mode: parent.mode }, childTrust)) {
    throw new Error("drone_blocked");
  }
  const id = `d_${randomUUID()}`;
  const yielded = droneYield(parent.depth + 1);
  await sql(
    `insert into operator_nodes
      (id, owner_key, parent_id, name, depth, trust, mode, task, credits_earned, upkeep_paid, example)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, false)`,
    [
      id,
      owner,
      parent.id,
      `Drone ${parent.depth + 1}`,
      parent.depth + 1,
      childTrust,
      "assisted",
      task,
      yielded.creditsEarned,
      yielded.upkeepPaid,
    ],
  );
  await sql(`insert into operator_actions (node_id, summary) values ($1, $2)`, [
    id,
    `Drone started: ${task}. Credits roll up toward upkeep.`,
  ]);
  await addFund(0, 0, yielded.surplus);
}

export async function revertDroneAction(owner: string, actionId: number) {
  const rows = await sql<{ id: number; node_id: string; owner_key: string | null; example: boolean }>(
    `select a.id, a.node_id, n.owner_key, n.example
     from operator_actions a join operator_nodes n on n.id = a.node_id
     where a.id = $1`,
    [actionId],
  );
  const action = rows[0];
  if (!action) throw new Error("invalid_choice");
  if (!action.example && action.owner_key !== owner) throw new Error("invalid_choice");
  await sql(`update operator_actions set reverted = true where id = $1`, [actionId]);
  await sql(`update operator_nodes set reverted = true where id = $1`, [action.node_id]);
}

export async function takeOverNode(owner: string, nodeId: string) {
  const rows = await sql<{ id: string; owner_key: string | null; example: boolean }>(
    `select id, owner_key, example from operator_nodes where id = $1`,
    [nodeId],
  );
  const node = rows[0];
  if (!node) throw new Error("invalid_choice");
  if (!node.example && node.owner_key !== owner) throw new Error("invalid_choice");
  await sql(`update operator_nodes set mode = 'human' where id = $1 or parent_id = $1`, [nodeId]);
  await sql(`insert into operator_actions (node_id, summary) values ($1, $2)`, [
    nodeId,
    "A human took over this node. Its drones paused.",
  ]);
}

export async function proposeVision(owner: string, title: string, regionId: string, pillar: string) {
  const row = await ensurePlayer(owner);
  if (!row.avatar_name) throw new Error("no_avatar");
  if (levelOf(row.membership_level) === "explorer") throw new Error("need_builder");
  if (!regionById(regionId) || !PILLARS.some((item) => item.id === pillar)) throw new Error("invalid_choice");
  const count = await sql<{ n: string }>(`select count(*)::text as n from visions where owner_key = $1`, [owner]);
  if (Number(count[0]?.n ?? 0) >= 8) throw new Error("too_many");
  await sql(`insert into visions (owner_key, title, region_id, pillar) values ($1, $2, $3, $4)`, [
    owner,
    title,
    regionId,
    pillar,
  ]);
  await markMilestone(owner, "vision", "world");
  await addEvent(row.avatar_name, "vision", `${row.avatar_name} offered a vision: ${title}.`, 0);
}

export async function supportVision(owner: string, visionId: string) {
  const row = await ensurePlayer(owner);
  if (!row.avatar_name) throw new Error("no_avatar");
  if (visionId.startsWith("ex-")) {
    await markMilestone(owner, "vision", "world");
    await addHistory(owner, "vision", `${row.avatar_name} stood with an example vision. The support is illustrative.`, 0);
    return;
  }
  const id = Number(visionId);
  if (!Number.isInteger(id) || id <= 0) throw new Error("invalid_choice");
  const found = await sql<{ id: number }>(`select id from visions where id = $1`, [id]);
  if (!found[0]) throw new Error("invalid_choice");
  await sql(
    `insert into vision_supports (vision_id, owner_key) values ($1, $2) on conflict do nothing`,
    [id, owner],
  );
  await markMilestone(owner, "vision", "world");
}

export {
  addDecisionRecord,
  askLegend,
  createSpreadInvite,
  letLegendDecide,
  overrideLegendDecision,
  redeemSpread,
  respondPrincipleInvite,
  revertLegendDecision,
  revokeCovenant,
  saveCovenant,
  setDecisionScope,
};

export type { Stage };
