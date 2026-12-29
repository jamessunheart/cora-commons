import { randomUUID } from "node:crypto";
import { regionById } from "./game";
import {
  EXAMPLE_RESONANCE,
  EXAMPLE_SPREADS,
  LEGENDS,
  SUNHEART_COVENANT,
  legendById,
} from "./examples";
import { sql } from "./db";
import { publicMemberLabel, viewerIsSignedOut } from "./reviewRules";
import {
  askLegendStub,
  covenantCanSave,
  decideLegendStub,
  isPlaceholderPrinciple,
  legendMatchScore,
  legendPrincipleInvite,
  principleOverlap,
  makeReferralCode,
  narrateLegendPrinciple,
  spreadLabel,
  type LegendDecisionRecord,
} from "./simulation";

function parseList(raw: string): string[] {
  try {
    const value = JSON.parse(raw) as unknown;
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function parseDecisions(raw: string): LegendDecisionRecord[] {
  try {
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return [];
    return value.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const row = item as Record<string, unknown>;
      if (typeof row.situation !== "string" || typeof row.decision !== "string" || typeof row.reasoning !== "string") {
        return [];
      }
      return [{ situation: row.situation, decision: row.decision, reasoning: row.reasoning }];
    });
  } catch {
    return [];
  }
}

export async function seedLegendWorld() {
  const resonance = await sql<{ id: number }>(`select id from legend_resonance where example = true limit 1`);
  if (!resonance[0]) {
    for (const item of EXAMPLE_RESONANCE) {
      await sql(
        `insert into legend_resonance (legend_id, person_name, region_id, principle, work, example)
         values ($1, $2, $3, $4, $5, true)`,
        [item.legendId, item.personName, item.regionId, item.principle, item.work],
      );
      await sql(`update ghosts set resonance = resonance + 4 where id = $1`, [item.legendId]);
    }
  }
  const spreads = await sql<{ id: string }>(`select id from legend_spreads where example = true limit 1`);
  if (!spreads[0]) {
    for (const [index, item] of EXAMPLE_SPREADS.entries()) {
      await sql(
        `insert into legend_spreads
          (id, legend_id, inviter_name, inviter_region_id, principle, referral_code, newcomer_name, newcomer_region_id, status, example)
         values ($1, $2, $3, $4, $5, $6, $7, $8, 'joined', true)`,
        [
          `spread-ex-${index + 1}`,
          item.legendId,
          item.inviterName,
          item.inviterRegionId,
          legendById(item.legendId)?.principles[0] ?? "a principle",
          `EE-EXAMPLE-${index + 1}`,
          item.newcomerName,
          item.newcomerRegionId,
        ],
      );
    }
  }
  const covenant = await sql<{ id: string }>(`select id from legacy_covenants where id = $1`, [SUNHEART_COVENANT.id]);
  if (!covenant[0]) {
    await sql(
      `insert into legacy_covenants
        (id, author_name, legend_name, principles, mission, voice, boundaries, stewards, sayings, decisions, consent, status, example)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, '[]', false, 'draft', true)`,
      [
        SUNHEART_COVENANT.id,
        SUNHEART_COVENANT.authorName,
        SUNHEART_COVENANT.legendName,
        JSON.stringify(SUNHEART_COVENANT.principles),
        SUNHEART_COVENANT.mission,
        SUNHEART_COVENANT.voice,
        SUNHEART_COVENANT.boundaries,
        SUNHEART_COVENANT.stewards,
        JSON.stringify(SUNHEART_COVENANT.sayings),
      ],
    );
  }
  const invites = await sql<{ id: string }>(`select id from legend_principle_invites where example = true limit 1`);
  if (!invites[0]) {
    const hypatia = legendById("legend-hypatia");
    if (hypatia) {
      const invite = legendPrincipleInvite({
        legendName: hypatia.name,
        principle: "Open learning",
        regionName: "Bali, Indonesia",
        reason: "Example invitation. A classroom in Bali matches open learning.",
      });
      await sql(
        `insert into legend_principle_invites
          (id, legend_id, principle, region_id, reason, goal, credit_reward, status, example)
         values ($1, $2, $3, 'bali', $4, $5, $6, 'invited', true)`,
        ["invite-ex-hypatia", hypatia.id, "Open learning", invite.reason, invite.goal, invite.creditReward],
      );
    }
  }
}

export async function legendExtras(owner: string | null, player: {
  regionId: string | null;
  contribution: string | null;
  avatarName: string | null;
  legendGuide: string | null;
  legendName: string | null;
} | null, signedOut = viewerIsSignedOut(owner)) {
  await seedLegendWorld();
  const resonanceRows = await sql<{
    legend_id: string;
    person_name: string;
    region_id: string;
    principle: string;
    work: string;
    example: boolean;
    owner_key: string | null;
    public_display: boolean | null;
  }>(`select r.legend_id, r.person_name, r.region_id, r.principle, r.work, r.example, r.owner_key,
            (select public_display from player_state s where s.owner_key = r.owner_key) as public_display
     from legend_resonance r
     order by r.created_at desc
     limit 40`);

  const ghosts = await sql<{ id: string; resonance: number }>(`select id, resonance from ghosts where kind = 'legend'`);
  const resonanceByLegend = new Map(ghosts.map((row) => [row.id, row.resonance]));

  const covenant = owner ? await readCovenant(owner) : null;
  const principleInvites = await listPrincipleInvites(owner, player, covenant?.principles ?? []);
  const spreads = await listSpreads(owner);
  const asks = owner
    ? await sql<{ id: number | string; situation: string; answer: string; cited: string }>(
        `select id, situation, answer, cited from legend_asks where owner_key = $1 order by created_at desc limit 8`,
        [owner],
      )
    : [];
  const decisions = owner
    ? await sql<{
        id: number | string;
        question: string;
        decision: string;
        scope: string;
        reverted: boolean;
        overridden: boolean;
      }>(
        `select id, question, decision, scope, reverted, overridden from legend_decisions where owner_key = $1 order by created_at desc limit 8`,
        [owner],
      )
    : [];
  const scopeRows = owner
    ? await sql<{ scope: string; project_name: string | null; opted_in: boolean }>(
        `select scope, project_name, opted_in from legend_decision_scopes where owner_key = $1 and covenant_id = $2`,
        [owner, covenant?.id ?? SUNHEART_COVENANT.id],
      )
    : [];

  const visibleResonance = resonanceRows.map((row) => ({
    ...row,
    person_name: publicMemberLabel({
      signedOut,
      name: row.person_name,
      example: row.example,
      mine: Boolean(owner && row.owner_key === owner),
      optedIn: Boolean(row.public_display),
      fallback: "A Legend",
    }),
  }));
  const threads = visibleResonance.flatMap((row) => {
    const legend = legendById(row.legend_id);
    const from = legend ? regionById(legend.regionId) : null;
    const to = regionById(row.region_id);
    if (!legend || !from || !to) return [];
    return [{
      legendId: legend.id,
      legendName: legend.name,
      fromLat: from.lat,
      fromLng: from.lng,
      toLat: to.lat,
      toLng: to.lng,
      personName: row.person_name,
      regionName: to.name.split(",")[0] ?? to.name,
      principle: row.principle,
      example: row.example,
    }];
  });

  return {
    legendGuide: player?.legendGuide ?? null,
    legendName: player?.legendName ?? covenant?.legendName ?? null,
    principleInvites,
    resonanceThreads: threads,
    spreads: spreads.cards,
    spreadLines: spreads.lines,
    covenant,
    sunheartExample: {
      id: SUNHEART_COVENANT.id,
      authorName: SUNHEART_COVENANT.authorName,
      legendName: SUNHEART_COVENANT.legendName,
      principles: SUNHEART_COVENANT.principles,
      mission: SUNHEART_COVENANT.mission,
      voice: SUNHEART_COVENANT.voice,
      boundaries: SUNHEART_COVENANT.boundaries,
      stewards: SUNHEART_COVENANT.stewards,
      status: "draft",
      active: false,
      label: SUNHEART_COVENANT.label,
    },
    legendAsks: asks.map((row) => ({
      id: Number(row.id),
      situation: row.situation,
      answer: row.answer,
      cited: row.cited,
    })),
    legendDecisions: decisions.map((row) => ({
      id: Number(row.id),
      question: row.question,
      decision: row.decision,
      scope: row.scope,
      reverted: row.reverted,
      overridden: row.overridden,
    })),
    decisionScope: scopeRows[0]
      ? { scope: scopeRows[0].scope, projectName: scopeRows[0].project_name, optedIn: scopeRows[0].opted_in }
      : null,
    resonanceByLegend,
    resonanceRows: visibleResonance,
  };
}

async function listPrincipleInvites(
  owner: string | null,
  player: { regionId: string | null; contribution: string | null; avatarName: string | null } | null,
  memberPrinciples: string[],
) {
  if (owner && player?.avatarName && player.regionId && player.contribution) {
    await ensureMatchedInvite(owner, player.regionId, player.contribution, memberPrinciples);
  }
  const rows = await sql<{
    id: string;
    legend_id: string;
    principle: string;
    region_id: string;
    reason: string;
    goal: string;
    credit_reward: number;
    status: string;
    example: boolean;
    owner_key: string | null;
  }>(
    `select id, legend_id, principle, region_id, reason, goal, credit_reward, status, example, owner_key
     from legend_principle_invites
     where example = true or owner_key = $1
     order by created_at desc
     limit 12`,
    [owner ?? ""],
  );
  return rows.flatMap((row) => {
    const legend = legendById(row.legend_id);
    const region = regionById(row.region_id);
    if (!legend || !region) return [];
    return [{
      id: row.id,
      legendId: legend.id,
      legendName: legend.name,
      principle: row.principle,
      regionId: region.id,
      regionName: region.name,
      reason: row.reason,
      goal: row.goal,
      creditReward: row.credit_reward,
      status: row.status,
      example: row.example,
    }];
  });
}

async function ensureMatchedInvite(owner: string, regionId: string, contribution: string, memberPrinciples: string[]) {
  const existing = await sql<{ id: string }>(
    `select id from legend_principle_invites where owner_key = $1 and status in ('invited', 'accepted') limit 1`,
    [owner],
  );
  if (existing[0]) return;
  const ranked = LEGENDS.map((legend) => ({
    legend,
    score: legendMatchScore({
      regionId,
      contribution,
      legendRegionId: legend.regionId,
      legendPillar: legend.pillar,
      interests: legend.interests,
    }) + legend.principles.reduce((sum, principle) => sum + principleOverlap(memberPrinciples, principle), 0),
  })).sort((a, b) => b.score - a.score);
  const chosen = ranked[0]?.legend ?? LEGENDS[0];
  const principle = memberPrinciples.find((item) => item.trim().length >= 3) ?? chosen.principles[0];
  const region = regionById(regionId);
  const reason = memberPrinciples.length
    ? `This invitation matches your own principle “${principle}”.`
    : chosen.regionId === regionId
      ? `Your home in ${region?.name ?? "this region"} matches this Legend's region.`
      : `Your contribution matches this Legend's principles.`;
  const invite = legendPrincipleInvite({
    legendName: chosen.name,
    principle,
    regionName: region?.name ?? "your region",
    reason,
  });
  await sql(
    `insert into legend_principle_invites
      (id, legend_id, owner_key, principle, region_id, reason, goal, credit_reward, status, example)
     values ($1, $2, $3, $4, $5, $6, $7, $8, 'invited', false)`,
    [`invite-${owner.slice(-8)}-${chosen.id}`, chosen.id, owner, principle, regionId, reason, invite.goal, invite.creditReward],
  );
}

async function listSpreads(owner: string | null) {
  const rows = await sql<{
    id: string;
    legend_id: string;
    inviter_name: string;
    inviter_region_id: string;
    principle: string;
    referral_code: string;
    newcomer_name: string | null;
    newcomer_region_id: string | null;
    status: string;
    example: boolean;
    inviter_key: string | null;
  }>(
    `select id, legend_id, inviter_name, inviter_region_id, principle, referral_code, newcomer_name, newcomer_region_id, status, example, inviter_key
     from legend_spreads
     where example = true or inviter_key = $1
     order by created_at desc
     limit 16`,
    [owner ?? ""],
  );
  const joinedByLegendRegion = new Map<string, number>();
  for (const row of rows) {
    if (row.status !== "joined" || !row.newcomer_region_id) continue;
    const key = `${row.legend_id}:${row.newcomer_region_id}`;
    joinedByLegendRegion.set(key, (joinedByLegendRegion.get(key) ?? 0) + 1);
  }
  const cards = rows.flatMap((row) => {
    const legend = legendById(row.legend_id);
    const inviter = regionById(row.inviter_region_id);
    const dest = row.newcomer_region_id ? regionById(row.newcomer_region_id) : null;
    if (!legend || !inviter) return [];
    const count = dest ? joinedByLegendRegion.get(`${row.legend_id}:${dest.id}`) ?? 1 : 0;
    return [{
      id: row.id,
      legendId: legend.id,
      legendName: legend.name,
      inviterName: row.inviter_name,
      inviterRegionName: inviter.name,
      principle: row.principle,
      referralCode: row.referral_code,
      newcomerName: row.newcomer_name,
      newcomerRegionName: dest?.name ?? null,
      status: row.status,
      example: row.example,
      label: dest ? spreadLabel(legend.name, count, dest.name.split(",")[0] ?? dest.name) : `${legend.name} invitation ready to share`,
    }];
  });
  const lines = rows.flatMap((row) => {
    if (row.status !== "joined" || !row.newcomer_region_id) return [];
    const from = regionById(row.inviter_region_id);
    const to = regionById(row.newcomer_region_id);
    const legend = legendById(row.legend_id);
    if (!from || !to || !legend) return [];
    const count = joinedByLegendRegion.get(`${row.legend_id}:${to.id}`) ?? 1;
    return [{
      fromLat: from.lat,
      fromLng: from.lng,
      toLat: to.lat,
      toLng: to.lng,
      label: spreadLabel(legend.name, count, to.name.split(",")[0] ?? to.name),
      example: row.example,
    }];
  });
  return { cards, lines };
}

async function readCovenant(owner: string) {
  const rows = await sql<{
    id: string;
    author_name: string;
    legend_name: string;
    principles: string;
    mission: string;
    voice: string;
    boundaries: string;
    stewards: string;
    sayings: string;
    decisions: string;
    consent: boolean;
    status: string;
    example: boolean;
  }>(
    `select id, author_name, legend_name, principles, mission, voice, boundaries, stewards, sayings, decisions, consent, status, example
     from legacy_covenants where owner_key = $1 and status <> 'revoked'`,
    [owner],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    authorName: row.author_name,
    legendName: row.legend_name,
    principles: parseList(row.principles),
    mission: row.mission,
    voice: row.voice,
    boundaries: row.boundaries,
    stewards: row.stewards,
    sayings: parseList(row.sayings),
    decisions: parseDecisions(row.decisions),
    consent: row.consent,
    status: row.status,
    example: row.example,
    active: row.status === "activated",
    label: row.status === "activated"
      ? `Legacy Legend, authored by ${row.author_name} in life.`
      : "Draft covenant. It activates only through the steward process.",
    mine: true,
  };
}

export async function respondPrincipleInvite(owner: string, inviteId: string, response: "accept" | "decline" | "complete", avatarName: string | null) {
  const rows = await sql<{
    id: string;
    legend_id: string;
    owner_key: string | null;
    principle: string;
    region_id: string;
    credit_reward: number;
    status: string;
    example: boolean;
  }>(`select id, legend_id, owner_key, principle, region_id, credit_reward, status, example from legend_principle_invites where id = $1`, [inviteId]);
  const invite = rows[0];
  if (!invite) throw new Error("invalid_choice");
  if (!invite.example && invite.owner_key !== owner) throw new Error("invalid_choice");
  if (response === "decline") {
    await sql(`update legend_principle_invites set status = 'declined' where id = $1`, [inviteId]);
    return;
  }
  if (response === "accept") {
    if (invite.status !== "invited") throw new Error("invalid_choice");
    await sql(`update legend_principle_invites set status = 'accepted' where id = $1`, [inviteId]);
    return;
  }
  if (invite.status !== "accepted" && invite.status !== "invited") throw new Error("invalid_choice");
  await sql(`update legend_principle_invites set status = 'completed' where id = $1`, [inviteId]);
  await sql(`update player_state set credits = credits + $2, updated_at = now() where owner_key = $1`, [owner, invite.credit_reward]);
  await sql(`update ghosts set resonance = resonance + 5, on_mission = false where id = $1`, [invite.legend_id]);
  const legend = legendById(invite.legend_id);
  const region = regionById(invite.region_id);
  await sql(
    `insert into legend_resonance (legend_id, person_name, region_id, principle, work, owner_key, example)
     values ($1, $2, $3, $4, $5, $6, false)`,
    [invite.legend_id, avatarName ?? "A member", invite.region_id, invite.principle, "carried the principle into the day", owner],
  );
  return narrateLegendPrinciple({
    personName: avatarName ?? "A member",
    regionName: region?.name.split(",")[0] ?? "a region",
    legendName: legend?.name ?? "Legend",
    principle: invite.principle,
    work: "lit a new piece of the work",
  });
}

export async function createSpreadInvite(owner: string, legendId: string, inviterName: string, regionId: string) {
  const legend = legendById(legendId);
  if (!legend || !regionById(regionId)) throw new Error("invalid_choice");
  const id = `spread-${randomUUID()}`;
  const code = makeReferralCode(legendId, randomUUID());
  await sql(
    `insert into legend_spreads
      (id, legend_id, inviter_key, inviter_name, inviter_region_id, principle, referral_code, status, example)
     values ($1, $2, $3, $4, $5, $6, $7, 'open', false)`,
    [id, legendId, owner, inviterName, regionId, legend.principles[0], code],
  );
  return code;
}

export async function redeemSpread(owner: string, code: string, newcomerName: string, regionId: string) {
  const rows = await sql<{
    id: string;
    legend_id: string;
    inviter_key: string | null;
    status: string;
    inviter_name: string;
  }>(`select id, legend_id, inviter_key, inviter_name, status from legend_spreads where referral_code = $1`, [code]);
  const spread = rows[0];
  if (!spread || spread.status === "joined") throw new Error("invalid_choice");
  if (spread.inviter_key === owner) throw new Error("invalid_choice");
  await sql(
    `update legend_spreads set status = 'joined', newcomer_name = $2, newcomer_region_id = $3 where id = $1`,
    [spread.id, newcomerName, regionId],
  );
  await sql(`update player_state set legend_guide = $2, invited_by_code = $3, updated_at = now() where owner_key = $1`, [
    owner,
    spread.legend_id,
    code,
  ]);
  await sql(`update ghosts set resonance = resonance + 6 where id = $1`, [spread.legend_id]);
  if (spread.inviter_key) {
    await sql(`update player_state set credits = credits + 4, updated_at = now() where owner_key = $1`, [spread.inviter_key]);
    const { noteSparkJoin } = await import("./founderPlay");
    await noteSparkJoin(spread.inviter_key, newcomerName, spread.inviter_name, code);
  }
}

export async function saveCovenant(owner: string, input: {
  authorName: string;
  principles: string[];
  mission: string;
  voice: string;
  boundaries: string;
  stewards: string;
  consent: boolean;
}) {
  if (!covenantCanSave(input)) throw new Error("need_consent");
  const existing = await sql<{ id: string }>(`select id from legacy_covenants where owner_key = $1`, [owner]);
  const id = existing[0]?.id ?? `covenant-${randomUUID()}`;
  await sql(
    `insert into legacy_covenants
      (id, owner_key, author_name, legend_name, principles, mission, voice, boundaries, stewards, consent, status, example, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, 'consented', false, now())
     on conflict (id) do update set
       author_name = excluded.author_name,
       legend_name = excluded.legend_name,
       principles = excluded.principles,
       mission = excluded.mission,
       voice = excluded.voice,
       boundaries = excluded.boundaries,
       stewards = excluded.stewards,
       consent = true,
       status = 'consented',
       updated_at = now()`,
    [
      id,
      owner,
      input.authorName,
      `The Legend of ${input.authorName}`,
      JSON.stringify(input.principles.slice(0, 5)),
      input.mission,
      input.voice,
      input.boundaries,
      input.stewards,
    ],
  );
}

export async function revokeCovenant(owner: string) {
  await sql(
    `update legacy_covenants set status = 'revoked', consent = false, updated_at = now() where owner_key = $1`,
    [owner],
  );
}

export async function addDecisionRecord(owner: string, record: LegendDecisionRecord) {
  const rows = await sql<{ id: string; decisions: string; status: string }>(
    `select id, decisions, status from legacy_covenants where owner_key = $1 and status <> 'revoked'`,
    [owner],
  );
  const row = rows[0];
  if (!row) throw new Error("invalid_choice");
  const decisions = parseDecisions(row.decisions);
  decisions.push(record);
  await sql(`update legacy_covenants set decisions = $2, updated_at = now() where id = $1`, [row.id, JSON.stringify(decisions.slice(-20))]);
}

async function covenantForAsk(owner: string, covenantId: string) {
  if (covenantId === SUNHEART_COVENANT.id) {
    return {
      id: SUNHEART_COVENANT.id,
      authorName: SUNHEART_COVENANT.authorName,
      active: false,
      principles: SUNHEART_COVENANT.principles,
      sayings: SUNHEART_COVENANT.sayings,
      decisions: [] as LegendDecisionRecord[],
    };
  }
  const mine = await readCovenant(owner);
  if (mine && mine.id === covenantId) {
    return {
      id: mine.id,
      authorName: mine.authorName,
      active: mine.active,
      principles: mine.principles,
      sayings: mine.sayings,
      decisions: mine.decisions,
    };
  }
  const historical = legendById(covenantId);
  if (historical) {
    return {
      id: historical.id,
      authorName: historical.inspiredBy,
      active: true,
      principles: historical.principles,
      sayings: [],
      decisions: [],
    };
  }
  throw new Error("invalid_choice");
}

export async function askLegend(owner: string, covenantId: string, situation: string) {
  const covenant = await covenantForAsk(owner, covenantId);
  const result = askLegendStub({ ...covenant, situation });
  await sql(
    `insert into legend_asks (covenant_id, owner_key, situation, answer, cited) values ($1, $2, $3, $4, $5)`,
    [covenant.id, owner, situation, result.answer, result.cited],
  );
  return result;
}

export async function setDecisionScope(owner: string, covenantId: string, scope: string, projectName: string | null, optedIn: boolean) {
  await sql(
    `insert into legend_decision_scopes (owner_key, covenant_id, scope, project_name, opted_in, updated_at)
     values ($1, $2, $3, $4, $5, now())
     on conflict (owner_key, covenant_id) do update set
       scope = excluded.scope, project_name = excluded.project_name, opted_in = excluded.opted_in, updated_at = now()`,
    [owner, covenantId, scope, projectName, optedIn],
  );
}

export async function letLegendDecide(owner: string, covenantId: string, question: string) {
  const covenant = await covenantForAsk(owner, covenantId);
  const scopes = await sql<{ scope: string; project_name: string | null; opted_in: boolean }>(
    `select scope, project_name, opted_in from legend_decision_scopes where owner_key = $1 and covenant_id = $2`,
    [owner, covenantId],
  );
  const scope = scopes[0];
  const result = decideLegendStub({
    authorName: covenant.authorName,
    optedIn: Boolean(scope?.opted_in) && covenant.active,
    scope: scope?.scope ?? "",
    question,
    principles: covenant.principles.filter((item) => !isPlaceholderPrinciple(item)),
  });
  if (!result.allowed) throw new Error("no_consent");
  await sql(
    `insert into legend_decisions (covenant_id, owner_key, project_name, scope, question, decision)
     values ($1, $2, $3, $4, $5, $6)`,
    [covenant.id, owner, scope?.project_name ?? null, scope?.scope ?? "", question, result.decision],
  );
  return result;
}

export async function revertLegendDecision(owner: string, decisionId: number) {
  await sql(`update legend_decisions set reverted = true where id = $1 and owner_key = $2`, [decisionId, owner]);
}

export async function overrideLegendDecision(owner: string, decisionId: number) {
  await sql(`update legend_decisions set overridden = true where id = $1 and owner_key = $2`, [decisionId, owner]);
}

export function resonanceMapFor(legendId: string, rows: { legend_id: string; person_name: string; region_id: string; principle: string; work: string; example: boolean }[]) {
  return rows.flatMap((row) => {
    if (row.legend_id !== legendId) return [];
    const region = regionById(row.region_id);
    if (!region) return [];
    return [{
      personName: row.person_name,
      regionName: region.name,
      principle: row.principle,
      work: row.work,
      example: row.example,
    }];
  });
}
