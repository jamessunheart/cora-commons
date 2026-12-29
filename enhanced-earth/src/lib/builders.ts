import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { publicMemberLabel, viewerIsSignedOut } from "./reviewRules";
import { assertCanControlWorld, assertControlRate, logWorldControl } from "./worldControls";
import { flagMap, isMechanicFlag, MECHANICS } from "./mechanics";
import { seedFoundingHall } from "./founderPlay";
import {
  BUILDER_MERGE_CREDITS,
  canSupportProposal,
  guildRoleLabel,
  isGuildRole,
  nextMechanicStatus,
} from "./builderRules";

export {
  BUILDER_MERGE_CREDITS,
  canSupportProposal,
  cleanMechanicLink,
  cleanMechanicSummary,
  cleanMechanicTitle,
  GUILD_ROLES,
  guildRoleLabel,
  isGuildRole,
  nextMechanicStatus,
} from "./builderRules";

type ProposalRow = {
  id: string;
  owner_key: string;
  author_name: string;
  title: string;
  summary: string;
  status: string;
  support_count: number;
  test_link: string | null;
  feature_flag: string | null;
  review_note: string | null;
  example: boolean;
  merged_at: string | Date | null;
};

async function ensureFlags() {
  for (const mechanic of MECHANICS) {
    await sql(
      `insert into mechanic_flags (flag, enabled) values ($1, $2) on conflict (flag) do nothing`,
      [mechanic.flag, mechanic.defaultEnabled],
    );
  }
}

async function seedExamples() {
  const existing = await sql<{ id: string }>(`select id from mechanic_proposals where id = 'mech-ex-news'`);
  if (!existing[0]) {
    await sql(
      `insert into mechanic_proposals
        (id, owner_key, author_name, title, summary, status, support_count, feature_flag, example)
       values ('mech-ex-news', 'example', 'Mali · example', 'A quieter news card',
         'Show one mission and one rising region before the rest of the edition.',
         'proposed', 0, null, true)`,
    );
  }
  const hall = await sql<{ id: string }>(`select id from hall_of_builders where id = 'hall-ex-mali'`);
  if (!hall[0]) {
    await sql(
      `insert into hall_of_builders (id, owner_key, builder_name, mechanic_title, proposal_id, credits, example)
       values ('hall-ex-mali', null, 'Mali · example', 'Example hall glow', null, 0, true)`,
    );
  }
}

async function requireAvatar(owner: string) {
  const rows = await sql<{
    avatar_name: string | null;
    legend_name: string | null;
    membership_level: string;
    guild_role: string | null;
    builder_badge: boolean;
    agreed_at: string | Date | null;
  }>(
    `select avatar_name, legend_name, membership_level, guild_role, builder_badge, agreed_at
     from player_state where owner_key = $1`,
    [owner],
  );
  const row = rows[0];
  if (!row?.agreed_at) throw new Error("need_agreement");
  return row;
}

function builderName(row: { avatar_name: string | null; legend_name: string | null }): string {
  return row.avatar_name || row.legend_name || "A builder";
}

export async function joinGuild(owner: string, role: string) {
  if (!isGuildRole(role)) throw new Error("invalid_choice");
  const row = await requireAvatar(owner);
  await sql(`update player_state set guild_role = $2, updated_at = now() where owner_key = $1`, [owner, role]);
}

export async function proposeMechanic(owner: string, title: string, summary: string, flag: string | null) {
  const row = await requireAvatar(owner);
  if (!row.guild_role) throw new Error("need_guild");
  if (flag && !isMechanicFlag(flag)) throw new Error("invalid_choice");
  const open = await sql<{ n: string }>(
    `select count(*)::text as n from mechanic_proposals
     where owner_key = $1 and example = false and status not in ('merged', 'declined')`,
    [owner],
  );
  if (Number(open[0]?.n ?? 0) >= 6) throw new Error("too_many");
  const id = `mech_${randomUUID()}`;
  await sql(
    `insert into mechanic_proposals
      (id, owner_key, author_name, title, summary, status, feature_flag, example)
     values ($1, $2, $3, $4, $5, 'proposed', $6, false)`,
    [id, owner, builderName(row), title, summary, flag],
  );
  if (flag) {
    await sql(
      `insert into mechanic_flags (flag, enabled, proposal_id) values ($1, false, $2)
       on conflict (flag) do update set proposal_id = excluded.proposal_id`,
      [flag, id],
    );
  }
}

export async function supportMechanic(owner: string, proposalId: string) {
  await requireAvatar(owner);
  const rows = await sql<ProposalRow>(`select * from mechanic_proposals where id = $1`, [proposalId]);
  const proposal = rows[0];
  if (!proposal || proposal.status === "merged" || proposal.status === "declined") throw new Error("invalid_choice");
  if (!proposal.example && !canSupportProposal(proposal.owner_key, owner)) throw new Error("invalid_choice");
  await sql(
    `insert into mechanic_supports (proposal_id, owner_key) values ($1, $2) on conflict do nothing`,
    [proposalId, owner],
  );
  const count = await sql<{ n: string }>(
    `select count(*)::text as n from mechanic_supports where proposal_id = $1`,
    [proposalId],
  );
  const supportCount = Number(count[0]?.n ?? 0);
  const status = nextMechanicStatus(proposal.status, "support", supportCount) ?? proposal.status;
  await sql(
    `update mechanic_proposals set support_count = $2, status = $3 where id = $1`,
    [proposalId, supportCount, status],
  );
}

export async function linkMechanicTest(owner: string, proposalId: string, link: string) {
  const rows = await sql<ProposalRow>(`select * from mechanic_proposals where id = $1`, [proposalId]);
  const proposal = rows[0];
  if (!proposal || proposal.example || proposal.owner_key !== owner) throw new Error("invalid_choice");
  const status = nextMechanicStatus(proposal.status, "test", proposal.support_count);
  if (!status) throw new Error("invalid_choice");
  await sql(
    `update mechanic_proposals set test_link = $2, status = $3 where id = $1`,
    [proposalId, link, status],
  );
}

export async function startMechanicPlaytest(owner: string, proposalId: string) {
  const rows = await sql<ProposalRow>(`select * from mechanic_proposals where id = $1`, [proposalId]);
  const proposal = rows[0];
  if (!proposal || proposal.example || proposal.owner_key !== owner || !proposal.feature_flag) {
    throw new Error("invalid_choice");
  }
  const status = nextMechanicStatus(proposal.status, "playtest", proposal.support_count);
  if (!status) throw new Error("invalid_choice");
  await ensureFlags();
  await sql(
    `insert into mechanic_flags (flag, enabled, proposal_id) values ($1, false, $2)
     on conflict (flag) do update set proposal_id = excluded.proposal_id`,
    [proposal.feature_flag, proposalId],
  );
  await sql(`update mechanic_proposals set status = $2 where id = $1`, [proposalId, status]);
}

export async function setMechanicFlag(owner: string, kind: string, flag: string, enabled: boolean) {
  await assertCanControlWorld(owner, kind);
  if (!isMechanicFlag(flag)) throw new Error("invalid_choice");
  await ensureFlags();
  const current = await sql<{ enabled: boolean }>(`select enabled from mechanic_flags where flag = $1`, [flag]);
  const wasEnabled = current[0]?.enabled ?? false;
  if (wasEnabled === enabled) return;
  await assertControlRate(owner, `flag:${flag}`);
  await sql(
    `update mechanic_flags set enabled = $2, updated_at = now() where flag = $1`,
    [flag, enabled],
  );
  await logWorldControl(owner, `flag:${flag}`, wasEnabled ? "on" : "off", enabled ? "on" : "off");
}

export async function submitMechanicReview(owner: string, proposalId: string) {
  const rows = await sql<ProposalRow>(`select * from mechanic_proposals where id = $1`, [proposalId]);
  const proposal = rows[0];
  if (!proposal || proposal.example || proposal.owner_key !== owner) throw new Error("invalid_choice");
  const status = nextMechanicStatus(proposal.status, "submit", proposal.support_count);
  if (!status) throw new Error("invalid_choice");
  await sql(`update mechanic_proposals set status = $2 where id = $1`, [proposalId, status]);
}

export async function reviewMechanic(owner: string, proposalId: string, approve: boolean, note: string | null) {
  const row = await requireAvatar(owner);
  if (row.membership_level !== "steward") throw new Error("need_steward");
  const rows = await sql<ProposalRow>(`select * from mechanic_proposals where id = $1`, [proposalId]);
  const proposal = rows[0];
  if (!proposal || proposal.example) throw new Error("invalid_choice");
  const { mayReviewOwnMechanic } = await import("./reviewRules");
  if (!mayReviewOwnMechanic(proposal.owner_key, owner)) throw new Error("own_mechanic");
  const status = nextMechanicStatus(proposal.status, approve ? "approve" : "decline", proposal.support_count);
  if (!status) throw new Error("invalid_choice");
  await sql(
    `update mechanic_proposals set status = $2, review_note = $3 where id = $1`,
    [proposalId, status, note],
  );
}

export async function mergeMechanic(owner: string, proposalId: string) {
  const row = await requireAvatar(owner);
  if (row.membership_level !== "steward") throw new Error("need_steward");
  const rows = await sql<ProposalRow>(`select * from mechanic_proposals where id = $1`, [proposalId]);
  const proposal = rows[0];
  if (!proposal || proposal.example || proposal.merged_at) throw new Error("invalid_choice");
  const { mayReviewOwnMechanic } = await import("./reviewRules");
  if (!mayReviewOwnMechanic(proposal.owner_key, owner)) throw new Error("own_mechanic");
  const status = nextMechanicStatus(proposal.status, "merge", proposal.support_count);
  if (!status) throw new Error("invalid_choice");
  await sql(
    `update mechanic_proposals set status = 'merged', merged_at = now() where id = $1 and merged_at is null`,
    [proposalId],
  );
  await sql(
    `update player_state set builder_badge = true, credits = credits + $2, updated_at = now() where owner_key = $1`,
    [proposal.owner_key, BUILDER_MERGE_CREDITS],
  );
  await sql(
    `insert into player_history (owner_key, kind, summary, points_delta, credits_delta)
     values ($1, 'builder-merge', $2, 0, $3)`,
    [
      proposal.owner_key,
      `Your mechanic "${proposal.title}" was merged. Builder badge and ${BUILDER_MERGE_CREDITS} illustrative credits.`,
      BUILDER_MERGE_CREDITS,
    ],
  );
  await sql(
    `insert into hall_of_builders (id, owner_key, builder_name, mechanic_title, proposal_id, credits, example)
     values ($1, $2, $3, $4, $5, $6, false)`,
    [`hall_${randomUUID()}`, proposal.owner_key, proposal.author_name, proposal.title, proposal.id, BUILDER_MERGE_CREDITS],
  );
  if (proposal.feature_flag && isMechanicFlag(proposal.feature_flag)) {
    const current = await sql<{ enabled: boolean }>(`select enabled from mechanic_flags where flag = $1`, [proposal.feature_flag]);
    await sql(
      `update mechanic_flags set enabled = true, updated_at = now() where flag = $1`,
      [proposal.feature_flag],
    );
    if (!current[0]?.enabled) {
      await logWorldControl(owner, `flag:${proposal.feature_flag}`, "off", "on");
    }
  }
}

export async function buildersWorld(owner: string | null, signedOut = viewerIsSignedOut(owner)) {
  await ensureFlags();
  await seedExamples();
  await seedFoundingHall();
  const mine = owner
    ? await sql<{ guild_role: string | null; builder_badge: boolean; membership_level: string }>(
        `select guild_role, builder_badge, membership_level from player_state where owner_key = $1`,
        [owner],
      )
    : [];
  const proposals = await sql<ProposalRow & { supported_by_me: boolean; public_display: boolean | null }>(
    `select p.*, exists(
        select 1 from mechanic_supports s where s.proposal_id = p.id and s.owner_key = $1
      ) as supported_by_me,
      (select public_display from player_state s where s.owner_key = p.owner_key) as public_display
     from mechanic_proposals p
     order by p.example asc, p.created_at desc
     limit 24`,
    [owner ?? ""],
  );
  const flags = await sql<{ flag: string; enabled: boolean }>(`select flag, enabled from mechanic_flags`);
  const hall = await sql<{
    id: string;
    owner_key: string | null;
    builder_name: string;
    mechanic_title: string;
    credits: number;
    example: boolean;
    public_display: boolean | null;
  }>(`select h.id, h.owner_key, h.builder_name, h.mechanic_title, h.credits, h.example,
            (select public_display from player_state s where s.owner_key = h.owner_key) as public_display
     from hall_of_builders h
     order by h.created_at desc
     limit 24`);
  const role = mine[0]?.guild_role ?? null;
  return {
    guildRole: role,
    guildRoleLabel: guildRoleLabel(role),
    builderBadge: mine[0]?.builder_badge ?? false,
    canReview: mine[0]?.membership_level === "steward",
    mergeCredits: BUILDER_MERGE_CREDITS,
    flags: flagMap(flags),
    mechanics: MECHANICS.map((mechanic) => ({
      id: mechanic.id,
      flag: mechanic.flag,
      title: mechanic.title,
      summary: mechanic.summary,
      enabled: flagMap(flags)[mechanic.flag] === true,
    })),
    proposals: proposals.map((proposal) => ({
      id: proposal.id,
      authorName: publicMemberLabel({
        signedOut,
        name: proposal.author_name,
        example: proposal.example,
        mine: Boolean(owner && proposal.owner_key === owner),
        optedIn: Boolean(proposal.public_display),
      }),
      title: proposal.title,
      summary: proposal.summary,
      status: proposal.status,
      supportCount: proposal.support_count,
      supportedByMe: proposal.supported_by_me,
      mine: Boolean(owner && proposal.owner_key === owner),
      testLink: proposal.test_link,
      featureFlag: proposal.feature_flag,
      reviewNote: proposal.review_note,
      example: proposal.example,
    })),
    hall: hall.map((entry) => ({
      id: entry.id,
      builderName: publicMemberLabel({
        signedOut,
        name: entry.builder_name,
        example: entry.example,
        mine: Boolean(owner && entry.owner_key === owner),
        optedIn: Boolean(entry.public_display),
      }),
      mechanicTitle: entry.mechanic_title,
      credits: entry.credits,
      example: entry.example,
    })),
  };
}
