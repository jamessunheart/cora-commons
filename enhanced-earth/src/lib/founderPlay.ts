import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { FOUNDING_AI } from "./founders";
import { cleanShortText } from "./simulation";
import { builderUnlocked, isLane, stewardUnlocked, weeklyVerified } from "../../mechanics/lanes-workbooks/index.ts";
import { cardScores } from "../../mechanics/guild-handoff/index.ts";
import { isFogged } from "../../mechanics/clarity-map/index.ts";
import { songStub, warmthForPass } from "../../mechanics/song-of-day/index.ts";
import { dormancyUpkeep, isDormant } from "../../mechanics/dormancy/index.ts";
import { cleanBreathCount, lightReach } from "../../mechanics/breath-gate/index.ts";
import { chargeStamina, RECOVERY_KINDS, strengthUnlocked } from "../../mechanics/recovery-charge/index.ts";
import { openFirstOutcome } from "../../mechanics/open-first/index.ts";
import { crossingMark, sharedNightSky, songStubUnlocked } from "../../mechanics/lucid-crossing/index.ts";
import { featuredSlotOpen, sparkRecord, sparkReport } from "../../mechanics/spark-ledger/index.ts";

type Payload = Record<string, unknown>;

async function readPlay(owner: string, flag: string): Promise<Payload> {
  const rows = await sql<{ payload: string }>(
    `select payload from mechanic_play where owner_key = $1 and flag = $2`,
    [owner, flag],
  );
  if (!rows[0]) return {};
  try {
    return JSON.parse(rows[0].payload) as Payload;
  } catch {
    return {};
  }
}

async function writePlay(owner: string, flag: string, payload: Payload) {
  await sql(
    `insert into mechanic_play (owner_key, flag, payload, updated_at)
     values ($1, $2, $3, now())
     on conflict (owner_key, flag) do update set payload = excluded.payload, updated_at = now()`,
    [owner, flag, JSON.stringify(payload)],
  );
}

async function flagOn(flag: string): Promise<boolean> {
  const rows = await sql<{ enabled: boolean }>(`select enabled from mechanic_flags where flag = $1`, [flag]);
  return rows[0]?.enabled === true;
}

async function requireFlag(flag: string) {
  if (!(await flagOn(flag))) throw new Error("flag_off");
}

async function playerKind(owner: string): Promise<string> {
  const rows = await sql<{ player_kind: string; avatar_name: string | null }>(
    `select player_kind, avatar_name from player_state where owner_key = $1`,
    [owner],
  );
  return rows[0]?.player_kind ?? "human";
}

async function addPoints(owner: string, kind: string, summary: string, points: number) {
  if (points === 0) return;
  await sql(`update player_state set points = points + $2, updated_at = now() where owner_key = $1`, [owner, points]);
  await sql(
    `insert into player_history (owner_key, kind, summary, points_delta, credits_delta) values ($1, $2, $3, $4, 0)`,
    [owner, kind, summary, points],
  );
}

export async function seedFoundingHall() {
  for (const founder of FOUNDING_AI) {
    const id = `hall-${founder.id}`;
    const existing = await sql<{ id: string }>(`select id from hall_of_builders where id = $1`, [id]);
    if (existing[0]) continue;
    await sql(
      `insert into hall_of_builders (id, owner_key, builder_name, mechanic_title, proposal_id, credits, example)
       values ($1, null, $2, $3, null, 12, false)`,
      [id, `AI · ${founder.name} · founding`, founder.mechanic],
    );
  }
}

export async function foundingPlay(owner: string | null) {
  await seedFoundingHall();
  const flags = await sql<{ flag: string; enabled: boolean }>(`select flag, enabled from mechanic_flags`);
  const on = Object.fromEntries(flags.map((row) => [row.flag, row.enabled]));
  const mine = owner ? {
    lanes: await readPlay(owner, "lanes-workbooks"),
    dormancy: await readPlay(owner, "dormancy"),
    breath: await readPlay(owner, "breath-gate"),
    recovery: await readPlay(owner, "recovery-charge"),
    song: await readPlay(owner, "song-of-day"),
    crossing: await readPlay(owner, "lucid-crossing"),
    sparks: await readPlay(owner, "spark-ledger"),
    open: await readPlay(owner, "open-first"),
  } : null;
  const cards = await sql<{ id: string; flag: string; owner_key: string | null; payload: string }>(
    `select id, flag, owner_key, payload from shared_mechanic order by created_at desc limit 40`,
  );
  const shared = cards.map((card) => {
    let payload: Payload = {};
    try { payload = JSON.parse(card.payload) as Payload; } catch { payload = {}; }
    return { id: card.id, flag: card.flag, mine: Boolean(owner && card.owner_key === owner), payload };
  });
  const breathCount = typeof mine?.breath.count === "number" ? mine.breath.count : 0;
  const idle = typeof mine?.dormancy.idleCycles === "number" ? mine.dormancy.idleCycles : 0;
  const overridden = mine?.dormancy.overridden === true;
  const sparkCount = typeof mine?.sparks.count === "number" ? mine.sparks.count : 0;
  const featuredNews = Boolean(on["spark-ledger"] && featuredSlotOpen(sparkCount, mine?.sparks.featuredYes === true));
  const ownSong = on["song-of-day"] && typeof mine?.song.stub === "string" ? mine.song.stub : null;
  return {
    flagsOn: on,
    lightReach: on["breath-gate"] ? lightReach(breathCount) : 1,
    breathGateOpen: Boolean(on["breath-gate"] && mine && mine.breath.gateOff !== true && mine.breath.day !== today()),
    dormant: Boolean(on.dormancy && isDormant(idle, overridden)),
    warmth: typeof mine?.song.warmth === "number" ? mine.song.warmth : 0,
    curiosity: typeof mine?.open.curiosity === "number" ? mine.open.curiosity : 0,
    resonance: typeof mine?.open.resonance === "number" ? mine.open.resonance : 0,
    mine,
    shared,
    songStub: ownSong,
    publicSong: on["song-of-day"] && mine?.song.public === true && typeof mine.song.stub === "string" ? mine.song.stub : null,
    featuredNews,
    sparkCount,
    sparkReport: sparkReport(sparkCount, featuredNews),
  };
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

export async function applyFounderAction(owner: string, action: string, body: Record<string, unknown>) {
  if (action === "lanes-check") {
    await requireFlag("lanes-workbooks");
    const lane = typeof body.lane === "string" ? body.lane : "";
    const note = typeof body.note === "string" ? cleanShortText(body.note, 3, 120) : null;
    if (!isLane(lane) || !note) throw new Error("invalid_choice");
    const play = await readPlay(owner, "lanes-workbooks");
    await writePlay(owner, "lanes-workbooks", { ...play, lane, skills: note, verifiedWeeks: play.verifiedWeeks ?? 0 });
    return;
  }
  if (action === "lanes-score") {
    await requireFlag("lanes-workbooks");
    const score = typeof body.score === "number" ? body.score : Number(body.score);
    if (!Number.isInteger(score) || score < 0 || score > 100) throw new Error("invalid_choice");
    const play = await readPlay(owner, "lanes-workbooks");
    const verifiedWeeks = weeklyVerified(score) ? Number(play.verifiedWeeks ?? 0) + 1 : Number(play.verifiedWeeks ?? 0);
    await writePlay(owner, "lanes-workbooks", { ...play, score, verified: weeklyVerified(score), verifiedWeeks, signedOff: false });
    return;
  }
  if (action === "lanes-sign") {
    await requireFlag("lanes-workbooks");
    if ((await playerKind(owner)) === "ai") throw new Error("invalid_choice");
    const target = typeof body.target === "string" ? body.target : owner;
    const play = await readPlay(target, "lanes-workbooks");
    const verifiedWeeks = Number(play.verifiedWeeks ?? 0);
    await writePlay(target, "lanes-workbooks", {
      ...play,
      signedOff: true,
      builderReady: builderUnlocked(verifiedWeeks, true),
      stewardReady: stewardUnlocked(play.explorerVerified === true, true),
    });
    return;
  }
  if (action === "handoff-create") {
    await requireFlag("guild-handoff");
    const title = typeof body.title === "string" ? cleanShortText(body.title, 3, 80) : null;
    const kind = body.kind === "human-only" ? "human-only" : body.kind === "agent-ready" ? "agent-ready" : "";
    if (!title || !kind) throw new Error("invalid_choice");
    await sql(
      `insert into shared_mechanic (id, flag, owner_key, payload) values ($1, 'guild-handoff', $2, $3)`,
      [`card_${randomUUID()}`, owner, JSON.stringify({ title, kind, claimedBy: null, verifiedBy: null, scored: false })],
    );
    return;
  }
  if (action === "handoff-claim" || action === "handoff-verify" || action === "handoff-override") {
    await requireFlag("guild-handoff");
    const id = typeof body.cardId === "string" ? body.cardId : "";
    const rows = await sql<{ payload: string }>(`select payload from shared_mechanic where id = $1 and flag = 'guild-handoff'`, [id]);
    if (!rows[0]) throw new Error("invalid_choice");
    const card = JSON.parse(rows[0].payload) as { title: string; kind: string; claimedBy: string | null; verifiedBy: string | null; scored: boolean };
    if (action === "handoff-claim") card.claimedBy = owner;
    if (action === "handoff-verify") {
      if (!card.claimedBy || card.claimedBy === owner) throw new Error("invalid_choice");
      card.verifiedBy = owner;
      card.scored = cardScores(card);
      if (card.scored) await addPoints(owner, "handoff", "You verified a guild handoff card. Illustrative points only.", 2);
    }
    if (action === "handoff-override") {
      if ((await playerKind(owner)) === "ai") throw new Error("invalid_choice");
      if (body.kind === "human-only" || body.kind === "agent-ready") card.kind = body.kind;
      card.claimedBy = null;
      card.verifiedBy = null;
      card.scored = false;
    }
    await sql(`update shared_mechanic set payload = $2 where id = $1`, [id, JSON.stringify(card)]);
    return;
  }
  if (action === "map-refresh") {
    await requireFlag("clarity-map");
    const line = typeof body.line === "string" ? cleanShortText(body.line, 3, 120) : null;
    if (!line) throw new Error("invalid_choice");
    const id = typeof body.cardId === "string" && body.cardId ? body.cardId : `map_${owner}`;
    await sql(
      `insert into shared_mechanic (id, flag, owner_key, payload) values ($1, 'clarity-map', $2, $3)
       on conflict (id) do update set payload = excluded.payload`,
      [id, owner, JSON.stringify({ goal: line, status: "live", nextMove: line, updatedAt: Date.now(), fogLifted: false, archived: false })],
    );
    return;
  }
  if (action === "map-lift") {
    await requireFlag("clarity-map");
    if ((await playerKind(owner)) === "ai") throw new Error("invalid_choice");
    const id = typeof body.cardId === "string" ? body.cardId : "";
    const rows = await sql<{ payload: string; owner_key: string | null }>(`select payload, owner_key from shared_mechanic where id = $1`, [id]);
    if (!rows[0]) throw new Error("invalid_choice");
    const card = JSON.parse(rows[0].payload) as Payload;
    card.fogLifted = true;
    await sql(`update shared_mechanic set payload = $2 where id = $1`, [id, JSON.stringify(card)]);
    return;
  }
  if (action === "song-offer") {
    await requireFlag("song-of-day");
    const deed = typeof body.deed === "string" ? cleanShortText(body.deed, 3, 120) : null;
    if (!deed) throw new Error("invalid_choice");
    const play = await readPlay(owner, "song-of-day");
    await writePlay(owner, "song-of-day", { ...play, deed, stub: songStub(deed), heard: true, public: false });
    return;
  }
  if (action === "song-decide") {
    await requireFlag("song-of-day");
    const play = await readPlay(owner, "song-of-day");
    await writePlay(owner, "song-of-day", { ...play, public: body.yes === true });
    return;
  }
  if (action === "song-pass") {
    await requireFlag("song-of-day");
    const play = await readPlay(owner, "song-of-day");
    if (play.public !== true) throw new Error("invalid_choice");
    const warmth = Number(play.warmth ?? 0) + warmthForPass(true);
    await writePlay(owner, "song-of-day", { ...play, warmth });
    return;
  }
  if (action === "dormancy-idle") {
    await requireFlag("dormancy");
    const play = await readPlay(owner, "dormancy");
    const idleCycles = Number(play.idleCycles ?? 0) + 1;
    await writePlay(owner, "dormancy", { ...play, idleCycles, overridden: false });
    return;
  }
  if (action === "dormancy-work") {
    await requireFlag("dormancy");
    const play = await readPlay(owner, "dormancy");
    await writePlay(owner, "dormancy", { ...play, idleCycles: 0 });
    await addPoints(owner, "dormancy-work", "Real work woke the avatar. Illustrative points only.", 1);
    return;
  }
  if (action === "dormancy-override") {
    await requireFlag("dormancy");
    if ((await playerKind(owner)) === "ai") throw new Error("invalid_choice");
    const play = await readPlay(owner, "dormancy");
    await writePlay(owner, "dormancy", { ...play, overridden: true });
    return;
  }
  if (action === "breath-count") {
    await requireFlag("breath-gate");
    const count = cleanBreathCount(typeof body.count === "number" ? body.count : Number(body.count));
    if (!count) throw new Error("invalid_choice");
    const play = await readPlay(owner, "breath-gate");
    await writePlay(owner, "breath-gate", { ...play, count, day: today(), shared: play.shared === true });
    return;
  }
  if (action === "breath-share") {
    await requireFlag("breath-gate");
    const play = await readPlay(owner, "breath-gate");
    if (typeof play.count !== "number") throw new Error("invalid_choice");
    await writePlay(owner, "breath-gate", { ...play, shared: true });
    await sql(
      `insert into shared_mechanic (id, flag, owner_key, payload) values ($1, 'breath-gate', $2, $3)
       on conflict (id) do update set payload = excluded.payload`,
      [`tide_${owner}`, owner, JSON.stringify({ count: play.count, day: play.day ?? today() })],
    );
    return;
  }
  if (action === "breath-gate") {
    await requireFlag("breath-gate");
    const play = await readPlay(owner, "breath-gate");
    await writePlay(owner, "breath-gate", { ...play, gateOff: body.off === true });
    return;
  }
  if (action === "recovery-log") {
    await requireFlag("recovery-charge");
    const kind = typeof body.kind === "string" ? body.kind : "";
    if (!(RECOVERY_KINDS as readonly string[]).includes(kind)) throw new Error("invalid_choice");
    const play = await readPlay(owner, "recovery-charge");
    const recovery = Number(play.recovery ?? 0) + 1;
    const training = Number(play.training ?? 0);
    const stamina = chargeStamina(Number(play.stamina ?? 6), true, false);
    await writePlay(owner, "recovery-charge", {
      ...play,
      recovery,
      training,
      stamina,
      private: play.private !== false,
      strength: strengthUnlocked(training, recovery),
      last: kind,
    });
    return;
  }
  if (action === "recovery-train") {
    await requireFlag("recovery-charge");
    const play = await readPlay(owner, "recovery-charge");
    const recoveredToday = play.last != null;
    const training = Number(play.training ?? 0) + 1;
    const recovery = Number(play.recovery ?? 0);
    await writePlay(owner, "recovery-charge", {
      ...play,
      training,
      stamina: chargeStamina(Number(play.stamina ?? 6), recoveredToday, true),
      strength: strengthUnlocked(training, recovery),
      private: true,
    });
    return;
  }
  if (action === "open-invite") {
    await requireFlag("open-first");
    const target = typeof body.target === "string" ? cleanShortText(body.target, 2, 40) : null;
    if (!target) throw new Error("invalid_choice");
    await sql(
      `insert into shared_mechanic (id, flag, owner_key, payload) values ($1, 'open-first', $2, $3)`,
      [`open_${randomUUID()}`, owner, JSON.stringify({ target, status: "open", paused: false })],
    );
    return;
  }
  if (action === "open-respond" || action === "open-pause") {
    await requireFlag("open-first");
    const id = typeof body.inviteId === "string" ? body.inviteId : "";
    const rows = await sql<{ owner_key: string | null; payload: string }>(
      `select owner_key, payload from shared_mechanic where id = $1 and flag = 'open-first'`,
      [id],
    );
    if (!rows[0]?.owner_key) throw new Error("invalid_choice");
    const invite = JSON.parse(rows[0].payload) as { target: string; status: string; paused: boolean };
    if (action === "open-pause") {
      if ((await playerKind(owner)) === "ai") throw new Error("invalid_choice");
      invite.paused = true;
    } else {
      const response = body.response === "accept" || body.response === "decline" || body.response === "ignore" ? body.response : null;
      if (!response || invite.paused) throw new Error("invalid_choice");
      invite.status = response;
      const outcome = openFirstOutcome(response);
      const sender = await readPlay(rows[0].owner_key, "open-first");
      await writePlay(rows[0].owner_key, "open-first", {
        ...sender,
        curiosity: Number(sender.curiosity ?? 0) + outcome.curiosity,
        resonance: Number(sender.resonance ?? 0) + outcome.resonanceEach,
      });
      if (response === "accept") {
        const receiver = await readPlay(owner, "open-first");
        await writePlay(owner, "open-first", { ...receiver, resonance: Number(receiver.resonance ?? 0) + outcome.resonanceEach });
      }
    }
    await sql(`update shared_mechanic set payload = $2 where id = $1`, [id, JSON.stringify(invite)]);
    return;
  }
  if (action === "crossing-log") {
    await requireFlag("lucid-crossing");
    const count = cleanBreathCount(typeof body.count === "number" ? body.count : Number(body.count));
    if (!count || body.carried !== true) throw new Error("invalid_choice");
    const play = await readPlay(owner, "lucid-crossing");
    const streak = crossingMark(count, true) ? Number(play.streak ?? 0) + 1 : 0;
    await writePlay(owner, "lucid-crossing", {
      ledger: "dream",
      count,
      streak,
      mark: true,
      song: songStubUnlocked(streak) ? songStub("a lucid crossing") : null,
      public: false,
      erased: false,
    });
    return;
  }
  if (action === "crossing-share") {
    await requireFlag("lucid-crossing");
    const play = await readPlay(owner, "lucid-crossing");
    if (typeof play.count !== "number" || play.erased === true) throw new Error("invalid_choice");
    await sql(
      `insert into shared_mechanic (id, flag, owner_key, payload) values ($1, 'lucid-crossing', $2, $3)
       on conflict (id) do update set payload = excluded.payload`,
      [`sky_${owner}`, owner, JSON.stringify(sharedNightSky(play.count))],
    );
    return;
  }
  if (action === "crossing-song") {
    await requireFlag("lucid-crossing");
    const play = await readPlay(owner, "lucid-crossing");
    await writePlay(owner, "lucid-crossing", { ...play, public: body.yes === true });
    return;
  }
  if (action === "crossing-erase") {
    await requireFlag("lucid-crossing");
    if ((await playerKind(owner)) === "ai") throw new Error("invalid_choice");
    await writePlay(owner, "lucid-crossing", { erased: true, count: 0, streak: 0, mark: false, public: false });
    await sql(`delete from shared_mechanic where id = $1`, [`sky_${owner}`]);
    return;
  }
  if (action === "spark-note") {
    await requireFlag("spark-ledger");
    const play = await readPlay(owner, "spark-ledger");
    await writePlay(owner, "spark-ledger", { ...play, count: Number(play.count ?? 0), featuredYes: body.yes === true });
    return;
  }
  throw new Error("invalid_choice");
}

type Spark = { name: string; broughtBy: string; kind: "join" | "engage"; code?: string };

async function addSpark(inviterKey: string, spark: Spark) {
  if (!(await flagOn("spark-ledger"))) return;
  const play = await readPlay(inviterKey, "spark-ledger");
  const sparks = Array.isArray(play.sparks) ? play.sparks as Spark[] : [];
  const already = sparks.some((item) => item.name === spark.name && item.code === spark.code);
  if (!already) sparks.push(spark);
  await writePlay(inviterKey, "spark-ledger", { ...play, sparks, count: sparks.length });
}

export async function noteSparkJoin(inviterKey: string, newcomerName: string, broughtBy: string, code: string) {
  await addSpark(inviterKey, { ...sparkRecord(newcomerName, broughtBy, "join"), code });
}

export async function noteSparkEngage(owner: string, code: string, engagerName: string) {
  const rows = await sql<{ inviter_key: string | null; inviter_name: string }>(
    `select inviter_key, inviter_name from legend_spreads where referral_code = $1`,
    [code],
  );
  const spread = rows[0];
  if (!spread?.inviter_key || spread.inviter_key === owner) return;
  await addSpark(spread.inviter_key, { ...sparkRecord(engagerName, spread.inviter_name, "engage"), code });
}

export async function playerDormant(owner: string): Promise<boolean> {
  if (!(await flagOn("dormancy"))) return false;
  const play = await readPlay(owner, "dormancy");
  return isDormant(Number(play.idleCycles ?? 0), play.overridden === true);
}

export function dormantUpkeep(base: number, dormant: boolean): number {
  return dormancyUpkeep(base, dormant);
}

export function mapCardFogged(updatedAt: number, lifted: boolean): boolean {
  return isFogged(updatedAt, Date.now(), lifted);
}
