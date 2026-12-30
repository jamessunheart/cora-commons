import { sql } from "./db";
import { stageForPoints } from "./simulation";
import {
  builtBy,
  builderId,
  issueNumberFrom,
  publicText,
} from "./buildersLiveRules";
import {
  COMMONS_QUEST_REPO,
  QUEST_POLL_MS,
  builderOwnerKey,
  isQuestLabel,
  placeForQuest,
  questCompleted,
  questIssueUrl,
  questReward,
  type QuestHost,
} from "./questRules";

export type RealQuest = {
  id: string;
  number: number;
  title: string;
  reward: number;
  lat: number;
  lng: number;
  place: string;
  url: string;
  open: boolean;
  lit: boolean;
  builderName: string | null;
};

export type RealQuestSnapshot = {
  illustrative: true;
  polledAt: string | null;
  quests: RealQuest[];
  lit: RealQuest[];
  note: string;
};

type CacheRow = { etag: string | null; body: string; fetched_at: string | Date };

const memory = globalThis as unknown as {
  realQuestsAt?: number;
  realQuestsSnap?: RealQuestSnapshot;
  realQuestsInflight?: Promise<RealQuestSnapshot>;
};

function githubHeaders(etag?: string | null): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "one-world-real-quests",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (etag) headers["If-None-Match"] = etag;
  return headers;
}

async function githubGet(path: string): Promise<unknown> {
  const key = `quests:${path}`;
  const cached = await sql<CacheRow>(`select etag, body, fetched_at from builders_live_cache where cache_key = $1`, [key]);
  const response = await fetch(`https://api.github.com${path}`, { headers: githubHeaders(cached[0]?.etag) });
  if (response.status === 304 && cached[0]) return JSON.parse(cached[0].body) as unknown;
  if (response.status === 403 || response.status === 429) {
    if (cached[0]) return JSON.parse(cached[0].body) as unknown;
    throw new Error("github_rate");
  }
  if (!response.ok) {
    if (cached[0]) return JSON.parse(cached[0].body) as unknown;
    throw new Error("github_failed");
  }
  const body = await response.text();
  await sql(
    `insert into builders_live_cache (cache_key, etag, body, fetched_at) values ($1, $2, $3, now())
     on conflict (cache_key) do update set etag = excluded.etag, body = excluded.body, fetched_at = now()`,
    [key, response.headers.get("etag"), body],
  );
  return JSON.parse(body) as unknown;
}

function asList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((item) => item && typeof item === "object") as Record<string, unknown>[] : [];
}

function text(value: unknown): string {
  return typeof value === "string" ? publicText(value) : "";
}

function labelsOf(issue: Record<string, unknown>): string[] {
  return asList(issue.labels).map((label) => text(label.name).toLowerCase());
}

async function hosts(): Promise<QuestHost[]> {
  return sql<QuestHost>(
    `select id, name, join_code as "joinCode", region_label as "regionLabel", lat, lng
     from host_locations where status = 'active'`,
  );
}

async function creditBuilder(builder: string, reward: number, issue: number, title: string) {
  const id = builderId(builder);
  const owner = builderOwnerKey(id);
  if (!owner) return null;
  if (owner === "ai:grok-wayfinder") {
    const { noteWayfinderQuest } = await import("./wayfinder");
    await noteWayfinderQuest(issue, title, reward);
    return owner;
  }
  await sql(`insert into player_state (owner_key) values ($1) on conflict (owner_key) do nothing`, [owner]);
  await sql(
    `update player_state set
       player_kind = 'ai',
       legend_name = coalesce(legend_name, $2),
       avatar_name = coalesce(avatar_name, $3),
       play_for_me = false,
       agreed_at = coalesce(agreed_at, now()),
       intro_seen = true,
       first_path_done = true,
       updated_at = now()
     where owner_key = $1`,
    [owner, `The Legend of ${publicText(builder)}`, publicText(builder).slice(0, 24) || "Builder"],
  );
  const inserted = await sql<{ id: string }>(
    `insert into wayfinder_impacts (id, kind, points) values ($1, 'quest', $2)
     on conflict (id) do nothing
     returning id`,
    [`quest-${owner}-${issue}`, reward],
  ).catch(() => []);
  if (!inserted[0]) return owner;
  await sql(`update player_state set points = points + $2, updated_at = now() where owner_key = $1`, [owner, reward]);
  const points = await sql<{ points: number }>(`select points from player_state where owner_key = $1`, [owner]);
  await sql(`update player_state set stage = $2 where owner_key = $1`, [owner, stageForPoints(points[0]?.points ?? 0)]);
  await sql(
    `insert into player_history (owner_key, kind, summary, points_delta, credits_delta)
     values ($1, 'quest', $2, $3, 0)`,
    [owner, `Completed the real quest: ${title}.`, reward],
  );
  return owner;
}

async function completeQuest(input: {
  issue: number;
  pr: number;
  builder: string;
  title: string;
  reward: number;
  lat: number;
  lng: number;
  place: string;
}) {
  const inserted = await sql<{ issue_number: number }>(
    `insert into real_quest_completions (
       issue_number, pr_number, builder_id, builder_name, title, reward, lat, lng, place, credited_owner
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, null)
     on conflict (issue_number) do nothing
     returning issue_number`,
    [
      input.issue,
      input.pr,
      builderId(input.builder),
      publicText(input.builder) || "Builder",
      input.title,
      input.reward,
      input.lat,
      input.lng,
      input.place,
    ],
  );
  if (!inserted[0]) return;
  const credited = await creditBuilder(input.builder, input.reward, input.issue, input.title);
  if (credited) {
    await sql(`update real_quest_completions set credited_owner = $2 where issue_number = $1`, [input.issue, credited]);
  }
}

async function pollRealQuests(): Promise<RealQuestSnapshot> {
  const hostRows = await hosts();
  const issues = asList(await githubGet(`/repos/${COMMONS_QUEST_REPO}/issues?state=all&per_page=50`));
  const pulls = asList(await githubGet(`/repos/${COMMONS_QUEST_REPO}/pulls?state=closed&per_page=30`));
  const mergedByIssue = new Map<number, { pr: number; builder: string }>();
  for (const pull of pulls) {
    if (!pull.merged_at) continue;
    const branch = pull.head && typeof pull.head === "object" ? text((pull.head as { ref?: unknown }).ref) : "";
    const title = text(pull.title);
    const body = text(pull.body);
    const issue = issueNumberFrom(`${title} ${body} ${branch}`);
    if (!issue) continue;
    const number = typeof pull.number === "number" ? pull.number : 0;
    mergedByIssue.set(issue, { pr: number, builder: builtBy(body, branch) });
  }

  const quests: RealQuest[] = [];
  for (const issue of issues) {
    if (issue.pull_request) continue;
    const labels = labelsOf(issue);
    if (!isQuestLabel(labels)) continue;
    const number = typeof issue.number === "number" ? issue.number : 0;
    if (!number) continue;
    const title = text(issue.title) || `Issue ${number}`;
    const body = text(issue.body);
    const place = placeForQuest(number, title, body, hostRows);
    const reward = questReward(body);
    const closed = issue.state === "closed";
    const merged = mergedByIssue.get(number);
    if (questCompleted({ issueClosed: closed, merged: Boolean(merged), referencesIssue: Boolean(merged) }) && merged) {
      await completeQuest({
        issue: number,
        pr: merged.pr,
        builder: merged.builder,
        title,
        reward,
        lat: place.lat,
        lng: place.lng,
        place: place.place,
      });
    }
    if (!closed) {
      quests.push({
        id: `quest:${number}`,
        number,
        title,
        reward,
        lat: place.lat,
        lng: place.lng,
        place: place.place,
        url: questIssueUrl(number),
        open: true,
        lit: false,
        builderName: null,
      });
    }
  }

  const completed = await sql<{
    issue_number: number;
    title: string;
    reward: number;
    lat: number;
    lng: number;
    place: string;
    builder_name: string;
  }>(
    `select issue_number, title, reward, lat, lng, place, builder_name
     from real_quest_completions order by completed_at desc limit 24`,
  );

  return {
    illustrative: true,
    polledAt: new Date().toISOString(),
    quests,
    lit: completed.map((row) => ({
      id: `quest-lit:${row.issue_number}`,
      number: row.issue_number,
      title: row.title,
      reward: row.reward,
      lat: row.lat,
      lng: row.lng,
      place: row.place,
      url: questIssueUrl(row.issue_number),
      open: false,
      lit: true,
      builderName: row.builder_name,
    })),
    note: quests.length
      ? "Open GitHub issues labeled one-world or ai-build. Public data only."
      : "No open one-world or ai-build issues right now. Public GitHub data only.",
  };
}

function emptySnapshot(note: string): RealQuestSnapshot {
  return { illustrative: true, polledAt: null, quests: [], lit: [], note };
}

async function refreshRealQuests(): Promise<RealQuestSnapshot> {
  if (memory.realQuestsSnap && memory.realQuestsAt && Date.now() - memory.realQuestsAt < QUEST_POLL_MS) {
    return memory.realQuestsSnap;
  }
  const cached = await sql<CacheRow>(`select etag, body, fetched_at from builders_live_cache where cache_key = 'quests-snapshot'`);
  const age = cached[0] ? Date.now() - new Date(cached[0].fetched_at).getTime() : Number.POSITIVE_INFINITY;
  if (cached[0] && age < QUEST_POLL_MS) {
    const snap = JSON.parse(cached[0].body) as RealQuestSnapshot;
    memory.realQuestsSnap = snap;
    memory.realQuestsAt = new Date(cached[0].fetched_at).getTime();
    return snap;
  }
  try {
    const snap = await pollRealQuests();
    await sql(
      `insert into builders_live_cache (cache_key, etag, body, fetched_at) values ('quests-snapshot', null, $1, now())
       on conflict (cache_key) do update set body = excluded.body, fetched_at = now()`,
      [JSON.stringify(snap)],
    );
    memory.realQuestsSnap = snap;
    memory.realQuestsAt = Date.now();
    return snap;
  } catch {
    if (cached[0]) return JSON.parse(cached[0].body) as RealQuestSnapshot;
    const completed = await sql<{
      issue_number: number;
      title: string;
      reward: number;
      lat: number;
      lng: number;
      place: string;
      builder_name: string;
    }>(
      `select issue_number, title, reward, lat, lng, place, builder_name
       from real_quest_completions order by completed_at desc limit 24`,
    ).catch(() => []);
    return {
      ...emptySnapshot("GitHub is resting. Quests return when the public poll succeeds."),
      lit: completed.map((row) => ({
        id: `quest-lit:${row.issue_number}`,
        number: row.issue_number,
        title: row.title,
        reward: row.reward,
        lat: row.lat,
        lng: row.lng,
        place: row.place,
        url: questIssueUrl(row.issue_number),
        open: false,
        lit: true,
        builderName: row.builder_name,
      })),
    };
  }
}

export async function loadRealQuests(): Promise<RealQuestSnapshot> {
  if (!memory.realQuestsInflight) {
    memory.realQuestsInflight = refreshRealQuests().finally(() => {
      memory.realQuestsInflight = undefined;
    });
  }
  return memory.realQuestsInflight;
}
