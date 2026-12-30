import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";

const liveCommit = "362125accdec1b0fc059a02b4b085954b99d5b4d";
const liveRepo = process.env.LIVE_APP_REPO || "/agent/repos/tmp-01372be220d6b027";
const liveDir = process.env.LIVE_APP_DIR || "/tmp/live-362125a";
const port = Number(process.env.ROLLBACK_PORT || 43143);
const base = `http://127.0.0.1:${port}`;
const databaseUrl = "postgresql://ubuntu@127.0.0.1:55432/rollback_362125a";
const releaseMigrations = new URL("../migrations/", import.meta.url);

async function ensureLiveTree() {
  if (existsSync(`${liveDir}/package.json`)) return;
  execFileSync("git", ["-C", liveRepo, "worktree", "add", "--detach", liveDir, liveCommit], { stdio: "inherit" });
}

async function applyMigration(client, file, sql) {
  await client.query(sql);
  await client.query("insert into schema_migrations (name) values ($1)", [file]);
}

async function seedAfter(client, file) {
  if (file === "027_claim_privacy_poll.sql") {
    await client.query(
      `insert into player_state (owner_key, avatar_name, legend_name, membership_level)
       values ('syn-live-player', 'Synthetic', 'Synthetic', 'builder')`,
    );
  }
  if (file === "028_build_invites.sql") {
    await client.query(
      `insert into build_invites (code, inviter_key, display_name) values ('syn-invite', 'syn-live-player', 'Synthetic')`,
    );
    await client.query(
      `insert into build_invite_joins (id, code, joiner_key) values ('syn-join', 'syn-invite', 'syn-live-player')`,
    );
  }
  if (file === "029_build_offers.sql") {
    await client.query(
      `insert into build_offers (id, owner_key, gift, words) values ('syn-offer', 'syn-live-player', 'A bench', 'Synthetic offer')`,
    );
  }
  if (file === "030_shared_record.sql") {
    await client.query(
      `insert into shared_record_rows (id, kind, by_name, added, event)
       values ('syn-legacy', 'claimed', 'Synthetic', now(), 'synthetic rollback row')`,
    );
  }
  if (file === "031_shared_record_consent.sql") {
    await client.query(
      `insert into shared_record_events (seq, event_id, consent, builder_name, status, piece_title, occurred_at)
       values (1, 'syn-event', 'yes', 'Synthetic', 'away', 'Synthetic piece', now())`,
    );
  }
  if (file === "032_shared_record_grants.sql") {
    await client.query(
      `insert into shared_record_grants (owner_key, scope) values ('syn-live-player', 'full_read')`,
    );
  }
  if (file === "033_shared_record_seats.sql") {
    await client.query(
      `insert into ai_player_tokens (id, token_hash, agent_name, issued_by, owner_key)
       values ('tok_syn_seat', 'syn-seat-hash', 'Synthetic guest', 'syn-live-player', 'ai:tok_syn_seat')`,
    );
    await client.query(
      `insert into shared_record_seats (token_id, seat_id, approved_by)
       values ('tok_syn_seat', 'claude', 'syn-live-player')`,
    );
  }
}

async function readable(client) {
  const player = await client.query(`select legend_name from player_state where owner_key = 'syn-live-player'`);
  const invite = await client.query(`select display_name from build_invites where code = 'syn-invite'`);
  const joined = await client.query(`select joiner_key from build_invite_joins where id = 'syn-join'`);
  const offer = await client.query(`select words from build_offers where id = 'syn-offer'`);
  const legacy = await client.query(`select event from shared_record_rows where id = 'syn-legacy'`);
  const event = await client.query(`select piece_title, builder_id, actor_role from shared_record_events where event_id = 'syn-event'`);
  const grant = await client.query(`select scope from shared_record_grants where owner_key = 'syn-live-player'`);
  const seat = await client.query(`select seat_id from shared_record_seats where token_id = 'tok_syn_seat' and revoked_at is null`);
  assert.equal(player.rows[0]?.legend_name, "Synthetic");
  assert.equal(invite.rows[0]?.display_name, "Synthetic");
  assert.equal(joined.rows[0]?.joiner_key, "syn-live-player");
  assert.equal(offer.rows[0]?.words, "Synthetic offer");
  assert.equal(legacy.rows[0]?.event, "synthetic rollback row");
  assert.equal(event.rows[0]?.piece_title, "Synthetic piece");
  assert.equal(event.rows[0]?.builder_id, "legacy:Synthetic");
  assert.equal(event.rows[0]?.actor_role, "builder");
  assert.equal(grant.rows[0]?.scope, "full_read");
  assert.equal(seat.rows[0]?.seat_id, "claude");
}

async function ensureDatabase() {
  const admin = new pg.Client({ connectionString: "postgresql://ubuntu@127.0.0.1:55432/postgres" });
  await admin.connect();
  await admin.query("select pg_terminate_backend(pid) from pg_stat_activity where datname = 'rollback_362125a' and pid <> pg_backend_pid()");
  await admin.query("drop database if exists rollback_362125a");
  await admin.query("create database rollback_362125a");
  await admin.end();

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  await client.query("create table schema_migrations (name text primary key, applied_at timestamptz not null default now())");
  const liveFiles = (await readdir(`${liveDir}/migrations`)).filter((name) => name.endsWith(".sql")).sort();
  for (const file of liveFiles) {
    await applyMigration(client, file, await readFile(`${liveDir}/migrations/${file}`, "utf8"));
    await seedAfter(client, file);
  }
  const later = (await readdir(releaseMigrations)).filter((name) => name.endsWith(".sql") && name > "027_claim_privacy_poll.sql").sort();
  assert.deepEqual(later, [
    "028_build_invites.sql",
    "029_build_offers.sql",
    "030_shared_record.sql",
    "031_shared_record_consent.sql",
    "032_shared_record_grants.sql",
    "033_shared_record_seats.sql",
  ]);
  for (const file of later) {
    await applyMigration(client, file, await readFile(new URL(file, releaseMigrations), "utf8"));
    await seedAfter(client, file);
  }
  await readable(client);
  const applied = await client.query("select name from schema_migrations order by name");
  await client.end();
  assert.equal(applied.rows.at(-1)?.name, "033_shared_record_seats.sql");
  assert.equal(applied.rows.some((row) => row.name === "028_build_invites.sql"), true);
}

async function ready() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`${base}/api/world`);
      if (response.ok || response.status === 429) return response;
    } catch {
      // The live app is still starting.
    }
    await delay(500);
  }
  throw new Error("The earlier live app did not boot.");
}

await ensureLiveTree();
if (!existsSync(`${liveDir}/node_modules/next`)) {
  execFileSync("npm", ["install"], { cwd: liveDir, stdio: "inherit" });
}
await ensureDatabase();

const child = spawn("npx", ["next", "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
  cwd: liveDir,
  stdio: "ignore",
  detached: true,
  env: { ...process.env, DATABASE_URL: databaseUrl, CURSOR_APP_ID: "", VERCEL: "" },
});

const routes = [
  "/",
  "/charter",
  "/api/world",
  "/api/state",
  "/api/export",
  "/api/builders-live",
  "/api/real-quests",
  "/api/ai",
  "/api/ai/world",
  "/api/ai/news",
  "/api/owner-claim-admin",
];

try {
  const world = await ready();
  const worldBody = await world.json();
  assert.equal(world.ok, true, JSON.stringify(worldBody).slice(0, 300));
  const results = [];
  for (const route of routes) {
    const response = await fetch(`${base}${route}`);
    results.push({ route, status: response.status });
    assert.equal(response.status < 500, true, `${route} returned ${response.status}`);
  }
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  await readable(client);
  await client.end();
  console.log(JSON.stringify({ liveCommit, schema: "001-033 in order", routes: results, seededPlayer: "Synthetic" }, null, 2));
  console.log("rollback check: the earlier live app booted and served its routes");
} finally {
  if (child.pid) {
    try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); }
  }
}
