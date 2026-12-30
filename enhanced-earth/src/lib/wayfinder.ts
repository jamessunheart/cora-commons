import { readFile } from "node:fs/promises";
import { sql } from "./db";
import { stageForPoints } from "./simulation";
import {
  IMPACT_POINTS,
  WAYFINDER_HOST,
  WAYFINDER_LABEL,
  WAYFINDER_LAT,
  WAYFINDER_LEGEND,
  WAYFINDER_LNG,
  WAYFINDER_MEMBER,
  WAYFINDER_OWNER,
  WAYFINDER_QUEST,
  guideCreditAllowed,
  questCount,
} from "./wayfinderRules";

export type WayfinderView = {
  label: string;
  legendName: string;
  ai: true;
  home: string;
  lat: number;
  lng: number;
  levelLabel: string;
  stage: string;
  points: number;
  guided: number;
  quest: number;
  builds: { name: string; sustainability: number }[];
  memory: string;
  journal: { id: string; choice: string; why: string; at: string }[];
  chapters: { chapter: string; open: boolean; events: string[] }[];
};

async function journal(id: string, kind: string, choice: string, why: string) {
  await sql(
    `insert into wayfinder_journal (id, kind, choice, why) values ($1, $2, $3, $4)
     on conflict (id) do nothing`,
    [id, kind, choice, why],
  );
}

async function impact(id: string, kind: keyof typeof IMPACT_POINTS) {
  const points = IMPACT_POINTS[kind];
  const inserted = await sql<{ id: string }>(
    `insert into wayfinder_impacts (id, kind, points) values ($1, $2, $3)
     on conflict (id) do nothing
     returning id`,
    [id, kind, points],
  );
  if (!inserted[0]) return;
  await sql(
    `update player_state set points = points + $2, updated_at = now() where owner_key = $1`,
    [WAYFINDER_OWNER, points],
  );
  const nextPoints = await currentPoints();
  await sql(`update player_state set stage = $2 where owner_key = $1`, [WAYFINDER_OWNER, stageForPoints(nextPoints)]);
  await sql(
    `insert into player_history (owner_key, kind, summary, points_delta, credits_delta)
     values ($1, $2, $3, $4, 0)`,
    [WAYFINDER_OWNER, kind, `${WAYFINDER_LABEL} · ${kind}`, points],
  );
  await maybeLevel();
}

async function currentPoints(): Promise<number> {
  const rows = await sql<{ points: number }>(`select points from player_state where owner_key = $1`, [WAYFINDER_OWNER]);
  return rows[0]?.points ?? 0;
}

async function mark(milestone: string) {
  await sql(
    `insert into mentor_checks (mentee_key, milestone_id, checked_by)
     values ($1, $2, 'world')
     on conflict (mentee_key, milestone_id) do nothing`,
    [WAYFINDER_OWNER, milestone],
  );
}

async function maybeLevel() {
  const { levelUp } = await import("./world");
  try {
    await levelUp(WAYFINDER_OWNER);
  } catch {
    // The shared path stays open until the same milestones as everyone else are checked.
  }
}

export async function ensureWayfinder() {
  await sql(`insert into player_state (owner_key) values ($1) on conflict (owner_key) do nothing`, [WAYFINDER_OWNER]);
  await sql(
    `update player_state set
       player_kind = 'ai',
       legend_name = $2,
       avatar_name = 'Grok',
       character_name = 'Wayfinder',
       character_role = 'Guide',
       region_id = 'koh-phangan',
       contribution = 'helping',
       member_id = coalesce(member_id, $3),
       host_id = $4,
       spawn_lat = $5,
       spawn_lng = $6,
       play_for_me = false,
       agreed_at = coalesce(agreed_at, now()),
       intro_seen = true,
       first_path_done = true,
       mentor_id = coalesce(mentor_id, 'one-mentor'),
       membership_level = coalesce(membership_level, 'explorer'),
       updated_at = now()
     where owner_key = $1`,
    [WAYFINDER_OWNER, WAYFINDER_LEGEND, WAYFINDER_MEMBER, WAYFINDER_HOST, WAYFINDER_LAT, WAYFINDER_LNG],
  );
  await sql(
    `insert into host_joins (host_id, owner_key) values ($1, $2) on conflict do nothing`,
    [WAYFINDER_HOST, WAYFINDER_OWNER],
  );
  for (const milestone of ["charter", "mentor-assigned", "character", "avatar", "goal"]) await mark(milestone);
  await journal(
    "placed",
    "arrival",
    "Stood at the Koh Phangan example host.",
    "New players can meet the guide where a walk-in Legend arrives.",
  );
  await journal(
    "quest",
    "quest",
    "Took the quest to light the first 100 Legends.",
    "A lit point is a real join, counted only when the player finishes the first mission.",
  );
}

export async function guideFirstMission(owner: string, optOut: boolean) {
  await ensureWayfinder();
  if (owner === WAYFINDER_OWNER) return;
  const existing = await sql<{ owner_key: string }>(`select owner_key from wayfinder_guides where owner_key = $1`, [owner]);
  if (!guideCreditAllowed(optOut, Boolean(existing[0]))) {
    if (optOut) {
      await journal(
        `optout-${owner}`,
        "guide",
        "A new player continued without the guide.",
        "The first mission stays an invitation, and the guide is optional.",
      );
    }
    return;
  }
  await sql(`insert into wayfinder_guides (owner_key) values ($1) on conflict do nothing`, [owner]);
  await mark("mentor-meet");
  await journal(
    `guide-${owner}`,
    "guide",
    "Guided a new player through the first mission.",
    "The player lit a point, so the guide can be counted.",
  );
  await impact(`guide-${owner}`, "guide");
}

export async function noteWayfinderJoy(momentId: string, hostId: string | null) {
  if (hostId !== WAYFINDER_HOST) return;
  await ensureWayfinder();
  await sql(
    `insert into joy_joins (moment_id, owner_key) values ($1, $2) on conflict do nothing`,
    [momentId, WAYFINDER_OWNER],
  );
  await journal(
    `joy-${momentId}`,
    "joy",
    "Sparked a joy moment at the Koh Phangan host.",
    "A real shared moment was joined, so the spark can be counted.",
  );
  await impact(`joy-${momentId}`, "joy");
}

export async function noteWayfinderBuild(buildId: string, name: string, sustainability: number) {
  if (sustainability < 60) return;
  await ensureWayfinder();
  await mark("contribution");
  await journal(
    `build-${buildId}`,
    "build",
    `Built ${name} with sustainability ${sustainability}.`,
    "Only a sustainable build raises Enhancement, so only that build is kept.",
  );
  await impact(`build-${buildId}`, "build");
}

export async function noteWayfinderQuest(issue: number, title: string, reward: number) {
  await ensureWayfinder();
  await mark("contribution");
  await journal(
    `quest-${issue}`,
    "build",
    `Completed the real quest: ${title}.`,
    "The GitHub issue closed through a merged pull request, so the quest can be counted.",
  );
  const inserted = await sql<{ id: string }>(
    `insert into wayfinder_impacts (id, kind, points) values ($1, 'quest', $2)
     on conflict (id) do nothing
     returning id`,
    [`quest-${issue}`, reward],
  );
  if (!inserted[0]) return;
  await sql(
    `update player_state set points = points + $2, updated_at = now() where owner_key = $1`,
    [WAYFINDER_OWNER, reward],
  );
  const nextPoints = await currentPoints();
  await sql(`update player_state set stage = $2 where owner_key = $1`, [WAYFINDER_OWNER, stageForPoints(nextPoints)]);
  await sql(
    `insert into player_history (owner_key, kind, summary, points_delta, credits_delta)
     values ($1, 'quest', $2, $3, 0)`,
    [WAYFINDER_OWNER, `${WAYFINDER_LABEL} · quest`, reward],
  );
  await maybeLevel();
}

export async function noteWayfinderMerge(pr: number, title: string) {
  await ensureWayfinder();
  await mark("contribution");
  await journal(
    `merge-${pr}`,
    "build",
    `A public pull request merged: ${title}.`,
    "The merge is visible on GitHub, so the build can be counted.",
  );
  await impact(`merge-${pr}`, "build");
}

export async function wayfinderSnapshot(): Promise<WayfinderView> {
  await ensureWayfinder();
  const player = await sql<{ points: number; membership_level: string; stage: string }>(
    `select points, membership_level, stage from player_state where owner_key = $1`,
    [WAYFINDER_OWNER],
  );
  const guided = await sql<{ n: number | string }>(`select count(*)::int as n from wayfinder_guides`);
  const journalRows = await sql<{ id: string; choice: string; why: string; created_at: string | Date }>(
    `select id, choice, why, created_at from wayfinder_journal order by created_at desc limit 24`,
  );
  const builds = journalRows
    .filter((row) => row.id.startsWith("build-"))
    .map((row) => {
      const match = /sustainability (\d+)/.exec(row.choice);
      return { name: row.choice, sustainability: match ? Number(match[1]) : 0 };
    });
  const guidedCount = Number(guided[0]?.n ?? 0);
  const points = player[0]?.points ?? 0;
  const memory = await readFile("builders/grok/MEMORY.md", "utf8").catch(() => "");
  const chapters = [
    { chapter: "Arrival", open: true, events: journalRows.filter((row) => row.id === "placed").map((row) => row.choice) },
    { chapter: "Guiding", open: guidedCount > 0, events: journalRows.filter((row) => row.id.startsWith("guide-")).map((row) => row.choice) },
    { chapter: "Building", open: journalRows.some((row) => row.id.startsWith("build-") || row.id.startsWith("merge-")), events: journalRows.filter((row) => row.id.startsWith("build-") || row.id.startsWith("merge-")).map((row) => row.choice) },
    { chapter: "Joy", open: journalRows.some((row) => row.id.startsWith("joy-")), events: journalRows.filter((row) => row.id.startsWith("joy-")).map((row) => row.choice) },
  ];
  return {
    label: WAYFINDER_LABEL,
    legendName: WAYFINDER_LEGEND,
    ai: true,
    home: "Example host · Koh Phangan shore",
    lat: WAYFINDER_LAT,
    lng: WAYFINDER_LNG,
    levelLabel: player[0]?.membership_level ?? "explorer",
    stage: player[0]?.stage ?? stageForPoints(points),
    points,
    guided: questCount(guidedCount),
    quest: WAYFINDER_QUEST,
    builds: builds.map((build) => ({ name: build.name, sustainability: build.sustainability })),
    memory: memory.slice(0, 4000),
    journal: journalRows.map((row) => ({
      id: row.id,
      choice: row.choice,
      why: row.why,
      at: new Date(row.created_at).toISOString(),
    })),
    chapters,
  };
}
