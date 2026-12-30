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
import { createDecipheriv, createHash } from "node:crypto";
import { claimWorld, ensureOwnerClaim } from "./ownerClaim.ts";
import { buildersWorld } from "./builders.ts";
import { loadWorld } from "./world.ts";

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

function openClaimCipher(payload: string, secret: string): string {
  const [ivText, tagText, dataText] = payload.split(".");
  const decipher = createDecipheriv("aes-256-gcm", createHash("sha256").update(secret).digest(), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(dataText, "base64url")), decipher.final()]).toString("utf8");
}

test("an owner claim binds once, expires, and stays out of the log", async () => {
  const saved = await sql<Record<string, unknown>>(`select * from world_owner where id = 'world'`);
  const claimOwner = `guest:claim-${Date.now()}`;
  try {
    await sql(
      `update world_owner
       set owner_key = null, claim_hash = null, retrieval_hash = null, claim_expires_at = null,
           claim_cipher = null, retrieval_cipher = null, claimed_at = null, updated_at = now()
       where id = 'world'`,
    );
    await ensureOwnerClaim();
    const issued = await sql<{ claim_cipher: string; claim_expires_at: string | Date }>(
      `select claim_cipher, claim_expires_at from world_owner where id = 'world'`,
    );
    const secret = await sql<{ secret: string }>(`select secret from guest_secret where id = 'world'`);
    const token = openClaimCipher(issued[0].claim_cipher, secret[0].secret);
    assert.equal(token.length >= 32, true);
    assert.equal(new Date(issued[0].claim_expires_at).getTime() > Date.now(), true);
    await assert.rejects(() => claimWorld(claimOwner, "b".repeat(43), "claim-test-ip"), /claim_invalid/);
    await claimWorld(claimOwner, token, "claim-test-ip");
    const bound = await sql<{ owner_key: string | null; claim_hash: string | null; claim_cipher: string | null }>(
      `select owner_key, claim_hash, claim_cipher from world_owner where id = 'world'`,
    );
    assert.equal(bound[0]?.owner_key, claimOwner);
    assert.equal(bound[0]?.claim_hash, null);
    assert.equal(bound[0]?.claim_cipher, null);
    await assert.rejects(() => claimWorld(`guest:other-${Date.now()}`, token, "claim-test-ip-2"), /claim_used/);
    const logs = await sql<{ detail: string }>(`select detail from world_owner_log order by id desc limit 8`);
    assert.equal(logs.some((row) => row.detail.includes(token)), false);

    await sql(
      `update world_owner
       set owner_key = null, claim_hash = null, retrieval_hash = null, claim_expires_at = null,
           claim_cipher = null, retrieval_cipher = null, claimed_at = null, updated_at = now()
       where id = 'world'`,
    );
    await ensureOwnerClaim();
    const again = await sql<{ claim_cipher: string }>(`select claim_cipher from world_owner where id = 'world'`);
    const expiredToken = openClaimCipher(again[0].claim_cipher, secret[0].secret);
    await sql(`update world_owner set claim_expires_at = now() - interval '1 minute' where id = 'world'`);
    await assert.rejects(() => claimWorld(claimOwner, expiredToken, "claim-test-ip-3"), /claim_expired/);
  } finally {
    const row = saved[0];
    if (row) {
      await sql(
        `update world_owner
         set owner_key = $1, claim_hash = $2, retrieval_hash = $3, claim_expires_at = $4,
             claim_cipher = $5, retrieval_cipher = $6, claimed_at = $7, updated_at = now()
         where id = 'world'`,
        [row.owner_key, row.claim_hash, row.retrieval_hash, row.claim_expires_at, row.claim_cipher, row.retrieval_cipher, row.claimed_at],
      );
    }
  }
});

test("signed-out visitors see mentor roles and not member names", async () => {
  const mentor = `guest:mentor-${Date.now()}`;
  await agreeCharter(mentor);
  await nameLegend(mentor, "The Legend of Hidden");
  await createCharacter(mentor, "Hidden", "Guide");
  await createAvatar(mentor, "HiddenName", "koh-phangan", "helping");
  await sql(`update player_state set offers_mentor = true, public_display = false, updated_at = now() where owner_key = $1`, [mentor]);
  const hidden = await loadWorld(null, false);
  assert.equal(hidden.members.some((member) => member.name === "HiddenName"), false);
  assert.equal(hidden.mentors.some((item) => item.name === "HiddenName"), false);
  assert.equal(hidden.mentors.some((item) => item.kind === "human" && !item.example && item.name === "Human mentor"), true);
  const guild = await buildersWorld(null, true);
  assert.equal(JSON.stringify(guild).includes("HiddenName"), false);
  await sql(`update player_state set public_display = true, updated_at = now() where owner_key = $1`, [mentor]);
  const shown = await loadWorld(null, false);
  assert.equal(shown.members.some((member) => member.name === "HiddenName"), true);
  assert.equal(shown.mentors.some((item) => item.name === "HiddenName"), true);
  await deleteMember(mentor);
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
