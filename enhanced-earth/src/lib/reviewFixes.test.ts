import assert from "node:assert/strict";
import test from "node:test";
import { sql } from "./db.ts";
import { listHosts, joinHost } from "./hosts.ts";
import { mergeMechanic, proposeMechanic, reviewMechanic } from "./builders.ts";
import {
  agreeCharter,
  confirmWithMentor,
  createAvatar,
  createCharacter,
  deleteMember,
  levelUp,
  nameLegend,
  proposeVision,
  submitGoal,
} from "./world.ts";
import { issueAiToken } from "./aiPlayers.ts";

const owner = `guest:review-${Date.now()}`;

test("a new account completing every step stays Builder", async () => {
  await agreeCharter(owner);
  await nameLegend(owner, "The Legend of Review");
  await createCharacter(owner, "Reviewer", "Guide");
  await createAvatar(owner, "Reviewer", "koh-phangan", "helping");
  await submitGoal(owner, "Tend one small light.");
  await confirmWithMentor(owner);
  await levelUp(owner);
  await proposeVision(owner, "A quiet shore path", "koh-phangan", "planet");
  await sql(`update player_state set upkeep_paid = 2, updated_at = now() where owner_key = $1`, [owner]);
  await assert.rejects(() => confirmWithMentor(owner), /need_final_confirm/);
  await assert.rejects(() => levelUp(owner), /path_open/);
  const rows = await sql<{ membership_level: string }>(
    `select membership_level from player_state where owner_key = $1`,
    [owner],
  );
  assert.equal(rows[0]?.membership_level, "builder");
});

test("a proposer approving their own mechanic is refused", async () => {
  const steward = `guest:steward-${Date.now()}`;
  await agreeCharter(steward);
  await createCharacter(steward, "Steward", "Guide");
  await createAvatar(steward, "Steward", "lisbon", "helping");
  await sql(
    `update player_state set membership_level = 'steward', guild_role = 'designer', updated_at = now() where owner_key = $1`,
    [steward],
  );
  await proposeMechanic(steward, "Hall glow review", "Mark the hall with a quiet glow.", null);
  const proposal = await sql<{ id: string }>(
    `select id from mechanic_proposals where owner_key = $1 order by created_at desc limit 1`,
    [steward],
  );
  await sql(`update mechanic_proposals set status = 'review', support_count = 3 where id = $1`, [proposal[0].id]);
  await assert.rejects(() => reviewMechanic(steward, proposal[0].id, true, "Looks fine."), /own_mechanic/);
  await sql(`update mechanic_proposals set status = 'approved' where id = $1`, [proposal[0].id]);
  await assert.rejects(() => mergeMechanic(steward, proposal[0].id), /own_mechanic/);
});

test("signed-out host list has no join code and no member names", async () => {
  await joinHost(owner, "shorekpg");
  await sql(`update player_state set host_name_public = true where owner_key = $1`, [owner]);
  const hosts = await listHosts(null);
  const encoded = JSON.stringify(hosts);
  assert.equal(encoded.includes("shorekpg"), false);
  assert.equal(hosts.every((host) => host.joinCode === null), true);
  assert.equal(hosts.every((host) => host.joined.length === 0), true);
  assert.equal(hosts.some((host) => host.joinCount > 0), true);
});

test("one member cannot multiply the AI request limit with extra tokens", async () => {
  const issuer = `guest:tokens-${Date.now()}`;
  await agreeCharter(issuer);
  await issueAiToken(issuer, "One");
  await issueAiToken(issuer, "Two");
  await issueAiToken(issuer, "Three");
  await assert.rejects(() => issueAiToken(issuer, "Four"), /token_cap/);
  await deleteMember(issuer);
});

test("after delete, the person key remains only as a minimal marker", async () => {
  await issueAiToken(owner, "Review bot");
  await deleteMember(owner);
  const tables = await sql<{ table_name: string; column_name: string }>(
    `select table_name, column_name
     from information_schema.columns
     where table_schema = 'public'
       and column_name in ('owner_key', 'mentee_key', 'human_owner', 'ai_owner', 'issued_by', 'inviter_key', 'proposed_by', 'actor_key', 'guest_key', 'attached_owner', 'credited_owner')`,
  );
  const hits: string[] = [];
  for (const table of tables) {
    const rows = await sql<{ n: number | string }>(
      `select count(*)::int as n from ${table.table_name} where ${table.column_name} = $1`,
      [owner],
    );
    if (Number(rows[0]?.n ?? 0) > 0) hits.push(`${table.table_name}.${table.column_name}`);
  }
  assert.deepEqual(hits, ["player_state.owner_key"]);
  const marker = await sql<{ legend_name: string | null; avatar_name: string | null; host_id: string | null; deleted_at: string | Date | null }>(
    `select legend_name, avatar_name, host_id, deleted_at from player_state where owner_key = $1`,
    [owner],
  );
  assert.equal(marker[0]?.legend_name, null);
  assert.equal(marker[0]?.avatar_name, null);
  assert.equal(marker[0]?.host_id, null);
  assert.ok(marker[0]?.deleted_at);
});
