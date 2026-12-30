import { sql } from "./db";
import {
  BUILDER_HOMES,
  BUILDERS_LIVE_POLL_MS,
  COMMONS_REPO,
  builderId,
  builtBy,
  issueNumberFrom,
  mentionedBuilders,
  placeForIssue,
  publicMarkdown,
  publicText,
} from "./buildersLiveRules";
import { publicTalkAuthor, viewerIsSignedOut } from "./reviewRules";
import { freshAnswer, pullEvent, reviewEvent, unread, type VillageEvent } from "./villageTalk";

export type LiveBuilder = {
  id: string;
  name: string;
  kind: string;
  lat: number;
  lng: number;
  homeLat: number;
  homeLng: number;
  stage: "waiting" | "claimed" | "scaffold" | "review" | "lit";
  issue: number | null;
  place: string;
};

export type LiveFeedItem = {
  id: string;
  builderId: string;
  kind: string;
  summary: string;
  url: string;
  at: string;
};

export type LiveBeam = {
  fromId: string;
  toId: string;
  fromLat: number;
  fromLng: number;
  toLat: number;
  toLng: number;
  note: string;
};

export type BuildersLiveSnapshot = {
  illustrative: true;
  polledAt: string | null;
  source: string;
  builders: LiveBuilder[];
  structures: { id: string; builderId: string; lat: number; lng: number; lit: boolean; label: string }[];
  feed: LiveFeedItem[];
  history: LiveFeedItem[];
  beams: LiveBeam[];
  /** What the builders said to each other in pull requests and reviews, for the village. */
  village?: VillageEvent[];
  memories: { builderId: string; branch: string; memory: string; journal: string }[];
  talk: Record<string, { id: string; author: string; body: string; at: string; url: string | null; mine: boolean }[]>;
  note: string;
};

type CacheRow = { etag: string | null; body: string; fetched_at: string | Date };

const memory = globalThis as unknown as {
  buildersLiveAt?: number;
  buildersLiveSnap?: BuildersLiveSnapshot;
  buildersLiveInflight?: Promise<BuildersLiveSnapshot>;
};

function githubHeaders(etag?: string | null): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "one-world-builders-live",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (etag) headers["If-None-Match"] = etag;
  return headers;
}

async function githubGet(path: string, seen?: { fresh: boolean }): Promise<unknown> {
  const key = path;
  const cached = await sql<CacheRow>(`select etag, body, fetched_at from builders_live_cache where cache_key = $1`, [key]);
  const response = await fetch(`https://api.github.com${path}`, { headers: githubHeaders(cached[0]?.etag) });
  if (seen) seen.fresh = freshAnswer(response.status);
  if (response.status === 304 && cached[0]) return JSON.parse(cached[0].body) as unknown;
  if (response.status === 403 || response.status === 429) {
    if (cached[0]) return JSON.parse(cached[0].body) as unknown;
    throw new Error("github_rate");
  }
  if (response.status === 404) return null;
  if (!response.ok) {
    if (cached[0]) return JSON.parse(cached[0].body) as unknown;
    throw new Error("github_failed");
  }
  const body = await response.text();
  const etag = response.headers.get("etag");
  await sql(
    `insert into builders_live_cache (cache_key, etag, body, fetched_at) values ($1, $2, $3, now())
     on conflict (cache_key) do update set etag = excluded.etag, body = excluded.body, fetched_at = now()`,
    [key, etag, body],
  );
  return JSON.parse(body) as unknown;
}

function asList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((item) => item && typeof item === "object") as Record<string, unknown>[] : [];
}

function text(value: unknown): string {
  return typeof value === "string" ? publicText(value) : "";
}

function homeOf(id: string) {
  return BUILDER_HOMES.find((home) => home.id === id) ?? BUILDER_HOMES[3];
}

async function decodeContent(path: string, ref: string): Promise<string> {
  const data = await githubGet(`/repos/${COMMONS_REPO}/contents/${path}?ref=${encodeURIComponent(ref)}`);
  if (!data || typeof data !== "object") return "";
  const content = (data as { content?: unknown; encoding?: unknown }).content;
  if (typeof content !== "string") return "";
  return publicMarkdown(Buffer.from(content.replace(/\n/g, ""), "base64").toString("utf8")).slice(0, 4000);
}

async function postMergeNews(pr: number, title: string, builder: string) {
  const seen = await sql<{ pr_number: number }>(`select pr_number from builders_live_merged where pr_number = $1`, [pr]);
  if (seen[0]) return;
  const headline = `${builder} lit a structure on Enhanced Earth`;
  const body = JSON.stringify({
    date: new Date().toISOString().slice(0, 10),
    headline,
    missions: [publicText(title)],
    rising: ["Builders Live"],
    spotlight: builder,
    trend: [],
    example: false,
  });
  await sql(
    `insert into news_editions (edition_date, headline, body, example) values ($1, $2, $3, false)`,
    [new Date().toISOString().slice(0, 10), headline, body],
  );
  await sql(
    `insert into builders_live_merged (pr_number, builder_id, title, url) values ($1, $2, $3, $4)`,
    [pr, builderId(builder), publicText(title), `https://github.com/${COMMONS_REPO}/pull/${pr}`],
  );
}

async function refreshBuildersLive(): Promise<BuildersLiveSnapshot> {
  if (memory.buildersLiveSnap && memory.buildersLiveAt && Date.now() - memory.buildersLiveAt < BUILDERS_LIVE_POLL_MS) {
    return memory.buildersLiveSnap;
  }
  const cached = await sql<CacheRow>(`select etag, body, fetched_at from builders_live_cache where cache_key = 'snapshot'`);
  const age = cached[0] ? Date.now() - new Date(cached[0].fetched_at).getTime() : Number.POSITIVE_INFINITY;
  if (cached[0] && age < BUILDERS_LIVE_POLL_MS) {
    const snap = JSON.parse(cached[0].body) as BuildersLiveSnapshot;
    memory.buildersLiveSnap = snap;
    memory.buildersLiveAt = new Date(cached[0].fetched_at).getTime();
    return snap;
  }
  try {
    const snap = await pollBuildersLive();
    await sql(
      `insert into builders_live_cache (cache_key, etag, body, fetched_at) values ('snapshot', null, $1, now())
       on conflict (cache_key) do update set body = excluded.body, fetched_at = now()`,
      [JSON.stringify(snap)],
    );
    memory.buildersLiveSnap = snap;
    memory.buildersLiveAt = Date.now();
    return snap;
  } catch {
    if (cached[0]) {
      const old = JSON.parse(cached[0].body) as BuildersLiveSnapshot;
      return { ...old, village: unread(old.village ?? []) };
    }
    return emptySnapshot("GitHub is resting. The last public build view will return when the poll succeeds.");
  }
}

export async function loadBuildersLive(viewer: string | null): Promise<BuildersLiveSnapshot> {
  if (!memory.buildersLiveInflight) {
    memory.buildersLiveInflight = refreshBuildersLive().finally(() => {
      memory.buildersLiveInflight = undefined;
    });
  }
  return withTalk(await memory.buildersLiveInflight, viewer);
}

function emptySnapshot(note: string): BuildersLiveSnapshot {
  return {
    illustrative: true,
    polledAt: null,
    source: `https://github.com/${COMMONS_REPO}`,
    builders: BUILDER_HOMES.map((home) => ({
      id: home.id,
      name: home.name,
      kind: home.kind,
      lat: home.lat,
      lng: home.lng,
      homeLat: home.lat,
      homeLng: home.lng,
      stage: "waiting",
      issue: null,
      place: home.name,
    })),
    structures: [],
    feed: [],
    history: [],
    beams: [],
    memories: [],
    talk: {},
    note,
  };
}

async function pollBuildersLive(): Promise<BuildersLiveSnapshot> {
  const labeled = [
    ...asList(await githubGet(`/repos/${COMMONS_REPO}/issues?state=all&labels=one-world&per_page=30`)),
    ...asList(await githubGet(`/repos/${COMMONS_REPO}/issues?state=all&labels=ai-build&per_page=30`)),
  ];
  const seenIssues = new Set<number>();
  const issues = labeled.filter((issue) => {
    const number = typeof issue.number === "number" ? issue.number : null;
    if (number === null || seenIssues.has(number)) return false;
    seenIssues.add(number);
    return true;
  });
  const pullsSeen = { fresh: false };
  const pulls = asList(await githubGet(`/repos/${COMMONS_REPO}/pulls?state=all&per_page=30`, pullsSeen));
  const builders = new Map<string, LiveBuilder>();
  for (const home of BUILDER_HOMES) {
    builders.set(home.id, {
      id: home.id,
      name: home.name,
      kind: home.kind,
      lat: home.lat,
      lng: home.lng,
      homeLat: home.lat,
      homeLng: home.lng,
      stage: "waiting",
      issue: null,
      place: home.name,
    });
  }
  const feed: LiveFeedItem[] = [];
  const beams: LiveBeam[] = [];
  const structures: BuildersLiveSnapshot["structures"] = [];
  const village: VillageEvent[] = [];

  for (const issue of issues) {
    if (issue.pull_request) continue;
    const labels = asList(issue.labels).map((label) => text(label.name));
    if (!labels.includes("ai-build") && !labels.includes("one-world")) continue;
    const number = typeof issue.number === "number" ? issue.number : null;
    const title = text(issue.title);
    const body = text(issue.body);
    const place = placeForIssue(number, title, body);
    const assignee = issue.assignee && typeof issue.assignee === "object" ? text((issue.assignee as { login?: unknown }).login) : "";
    const id = assignee ? builderId(assignee) : null;
    if (id && builders.has(id) && issue.state === "open") {
      const builder = builders.get(id)!;
      builder.lat = place.lat;
      builder.lng = place.lng;
      builder.stage = "claimed";
      builder.issue = number;
      builder.place = place.place;
    }
    feed.push({
      id: `issue-${number}`,
      builderId: id ?? "human",
      kind: "issue",
      summary: title || `Issue ${number}`,
      url: text(issue.html_url) || `https://github.com/${COMMONS_REPO}/issues/${number}`,
      at: text(issue.updated_at) || new Date().toISOString(),
    });
  }

  for (const pull of pulls) {
    const branch = pull.head && typeof pull.head === "object" ? text((pull.head as { ref?: unknown }).ref) : "";
    if (!branch.startsWith("ai/") && !text(pull.body).toLowerCase().includes("built by:")) continue;
    const opened = pullEvent(pull);
    if (opened) village.push(opened);
    const name = builtBy(text(pull.body), branch);
    const id = builderId(name);
    const home = homeOf(id);
    const number = typeof pull.number === "number" ? pull.number : 0;
    const title = text(pull.title);
    const issueNo = issueNumberFrom(`${title} ${text(pull.body)} ${branch}`);
    const place = placeForIssue(issueNo, title, text(pull.body));
    const merged = Boolean(pull.merged_at);
    const current = builders.get(id) ?? {
      id,
      name: publicText(name) || home.name,
      kind: home.kind,
      lat: home.lat,
      lng: home.lng,
      homeLat: home.lat,
      homeLng: home.lng,
      stage: "waiting" as const,
      issue: issueNo,
      place: place.place,
    };
    current.lat = place.lat;
    current.lng = place.lng;
    current.issue = issueNo;
    current.place = place.place;
    current.stage = merged ? "lit" : "scaffold";
    builders.set(id, current);
    structures.push({
      id: `pr-${number}`,
      builderId: id,
      lat: place.lat,
      lng: place.lng,
      lit: merged,
      label: merged ? `${current.name} · lit` : `${current.name} · scaffold`,
    });
    feed.push({
      id: `pr-${number}`,
      builderId: id,
      kind: merged ? "merged" : "pull",
      summary: title || `Pull request ${number}`,
      url: text(pull.html_url) || `https://github.com/${COMMONS_REPO}/pull/${number}`,
      at: text(pull.updated_at) || new Date().toISOString(),
    });
    if (merged) await postMergeNews(number, title, current.name);
    if (merged && id === "grok") {
      const { noteWayfinderMerge } = await import("./wayfinder");
      await noteWayfinderMerge(number, title);
    }

    const openPullsSeen = structures.filter((item) => !item.lit).length;
    if (!merged && number && openPullsSeen <= 3) {
      const commits = asList(await githubGet(`/repos/${COMMONS_REPO}/pulls/${number}/commits?per_page=5`));
      for (const commit of commits) {
        const message = text((commit.commit as { message?: unknown } | undefined)?.message).split("\n")[0] ?? "";
        feed.push({
          id: `commit-${text(commit.sha).slice(0, 12)}`,
          builderId: id,
          kind: "commit",
          summary: message || "Commit",
          url: text(commit.html_url) || `https://github.com/${COMMONS_REPO}/pull/${number}`,
          at: text((commit.commit as { author?: { date?: unknown } } | undefined)?.author?.date) || new Date().toISOString(),
        });
      }
      const reviewsSeen = { fresh: false };
      const reviews = asList(await githubGet(`/repos/${COMMONS_REPO}/pulls/${number}/reviews?per_page=100`, reviewsSeen));
      if (opened) opened.read = pullsSeen.fresh && reviewsSeen.fresh;
      for (const review of reviews) {
        const said = reviewEvent(pull, review);
        if (said) village.push(said);
        const reviewer = review.user && typeof review.user === "object" ? text((review.user as { login?: unknown }).login) : "Reviewer";
        const reviewerId = builderId(reviewer);
        const reviewerHome = homeOf(reviewerId);
        if (!builders.has(reviewerId)) {
          builders.set(reviewerId, {
            id: reviewerId,
            name: reviewerHome.name,
            kind: reviewerHome.kind,
            lat: place.lat,
            lng: place.lng,
            homeLat: reviewerHome.lat,
            homeLng: reviewerHome.lng,
            stage: "review",
            issue: issueNo,
            place: place.place,
          });
        } else {
          const other = builders.get(reviewerId)!;
          other.lat = place.lat;
          other.lng = place.lng;
          other.stage = "review";
        }
        const reviewBody = text(review.body);
        feed.push({
          id: `review-${String(review.id ?? reviewer)}`,
          builderId: reviewerId,
          kind: "review",
          summary: reviewBody || `${reviewer} reviewed`,
          url: text(review.html_url) || text(pull.html_url),
          at: text(review.submitted_at) || new Date().toISOString(),
        });
        for (const target of mentionedBuilders(reviewBody)) {
          const from = builders.get(reviewerId);
          const to = builders.get(target);
          if (from && to && from.id !== to.id) {
            beams.push({
              fromId: from.id,
              toId: to.id,
              fromLat: from.lat,
              fromLng: from.lng,
              toLat: to.lat,
              toLng: to.lng,
              note: reviewBody.slice(0, 80),
            });
          }
        }
      }
    }
  }

  const memories: BuildersLiveSnapshot["memories"] = [];
  const refs = ["main", "cursor/one-world-enhanced-earth-0365"];
  for (const pull of pulls) {
    const branch = pull.head && typeof pull.head === "object" ? text((pull.head as { ref?: unknown }).ref) : "";
    if (branch.startsWith("ai/") && pull.state === "open") refs.push(branch);
  }
  for (const home of BUILDER_HOMES) {
    for (const ref of refs) {
      const memoryText = await decodeContent(`enhanced-earth/builders/${home.id}/MEMORY.md`, ref);
      const journal = await decodeContent(`enhanced-earth/builders/${home.id}/JOURNAL.md`, ref);
      if (!memoryText && !journal) continue;
      memories.push({ builderId: home.id, branch: ref, memory: memoryText, journal });
      for (const target of mentionedBuilders(`${memoryText} ${journal}`)) {
        const from = builders.get(home.id);
        const to = builders.get(target);
        if (from && to && from.id !== to.id) {
          beams.push({
            fromId: from.id,
            toId: to.id,
            fromLat: from.lat,
            fromLng: from.lng,
            toLat: to.lat,
            toLng: to.lng,
            note: `Note to ${to.name}`,
          });
        }
      }
    }
  }

  feed.sort((a, b) => b.at.localeCompare(a.at));
  return {
    illustrative: true,
    polledAt: new Date().toISOString(),
    source: `https://github.com/${COMMONS_REPO}`,
    builders: [...builders.values()],
    structures,
    feed: feed.slice(0, 24),
    history: feed.slice(0, 80),
    beams: beams.slice(0, 12),
    village: village.sort((a, b) => b.at - a.at).slice(0, 40),
    memories,
    talk: {},
    note: "Public GitHub activity only. No emails.",
  };
}

async function withTalk(snap: BuildersLiveSnapshot, viewer: string | null): Promise<BuildersLiveSnapshot> {
  const rows = await sql<{
    id: string;
    builder_id: string;
    owner_key: string | null;
    author_label: string;
    body: string;
    github_url: string | null;
    created_at: string | Date;
  }>(
    `select id, builder_id, owner_key, author_label, body, github_url, created_at
     from builder_talk where hidden = false order by created_at desc limit 80`,
  );
  const talk: BuildersLiveSnapshot["talk"] = {};
  const signedOut = viewerIsSignedOut(viewer);
  for (const row of rows) {
    const opted = row.owner_key
      ? await sql<{ public_display: boolean }>(`select public_display from player_state where owner_key = $1`, [row.owner_key])
      : [];
    talk[row.builder_id] ??= [];
    talk[row.builder_id].push({
      id: row.id,
      author: publicTalkAuthor(signedOut, publicText(row.author_label), Boolean(opted[0]?.public_display), Boolean(viewer && row.owner_key === viewer)),
      body: publicText(row.body),
      at: new Date(row.created_at).toISOString(),
      url: row.github_url,
      mine: Boolean(viewer && row.owner_key === viewer),
    });
  }
  return { ...snap, talk };
}

export async function postBuilderTalk(owner: string, kind: string, builderIdValue: string, body: string) {
  if (kind !== "person") throw new Error("need_sign_in");
  const clean = publicText(body).slice(0, 280);
  if (clean.length < 2) throw new Error("invalid_choice");
  const id = builderId(builderIdValue);
  const rate = await sql<{ window_start: string | Date; hits: number }>(
    `select window_start, hits from builder_talk_rate where owner_key = $1`,
    [owner],
  );
  const started = rate[0]?.window_start ? new Date(rate[0].window_start).getTime() : null;
  if (started !== null && Date.now() - started < 10 * 60 * 1000 && (rate[0]?.hits ?? 0) >= 6) throw new Error("talk_rate");
  if (started === null || Date.now() - started >= 10 * 60 * 1000) {
    await sql(
      `insert into builder_talk_rate (owner_key, window_start, hits) values ($1, now(), 1)
       on conflict (owner_key) do update set window_start = now(), hits = 1`,
      [owner],
    );
  } else {
    await sql(`update builder_talk_rate set hits = hits + 1 where owner_key = $1`, [owner]);
  }
  const labelRows = await sql<{ avatar_name: string | null; legend_name: string | null }>(
    `select avatar_name, legend_name from player_state where owner_key = $1`,
    [owner],
  );
  const author = publicText(labelRows[0]?.avatar_name || labelRows[0]?.legend_name || "A member");
  const messageId = `talk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const githubUrl: string | null = null;
  await sql(
    `insert into builder_talk (id, builder_id, owner_key, author_label, body, source, github_url)
     values ($1, $2, $3, $4, $5, 'app', $6)`,
    [messageId, id, owner, author, clean, githubUrl],
  );
}

async function mirrorTalk(token: string, builder: string, author: string, body: string): Promise<string | null> {
  const title = `Talk to ${builder}`;
  const search = await fetch(
    `https://api.github.com/search/issues?q=${encodeURIComponent(`repo:${COMMONS_REPO} label:builder-talk "${title}"`)}`,
    { headers: { ...githubHeaders(), Authorization: `Bearer ${token}` } },
  );
  let number: number | null = null;
  if (search.ok) {
    const data = (await search.json()) as { items?: { number?: number; title?: string }[] };
    number = data.items?.find((item) => item.title === title)?.number ?? null;
  }
  if (!number) {
    const created = await fetch(`https://api.github.com/repos/${COMMONS_REPO}/issues`, {
      method: "POST",
      headers: { ...githubHeaders(), Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ title, body: `Public talk thread for ${builder}. Replies here show in One World.`, labels: ["one-world", "builder-talk"] }),
    });
    if (!created.ok) return null;
    const issue = (await created.json()) as { number?: number };
    number = issue.number ?? null;
  }
  if (!number) return null;
  const comment = await fetch(`https://api.github.com/repos/${COMMONS_REPO}/issues/${number}/comments`, {
    method: "POST",
    headers: { ...githubHeaders(), Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ body: `${author}: ${body}` }),
  });
  if (!comment.ok) return `https://github.com/${COMMONS_REPO}/issues/${number}`;
  const posted = (await comment.json()) as { html_url?: string };
  return posted.html_url ?? `https://github.com/${COMMONS_REPO}/issues/${number}`;
}

export async function hideBuilderTalk(owner: string, kind: string, messageId: string) {
  const { assertCanControlWorld } = await import("./worldControls");
  await assertCanControlWorld(owner, kind);
  await sql(`update builder_talk set hidden = true where id = $1`, [messageId]);
}
