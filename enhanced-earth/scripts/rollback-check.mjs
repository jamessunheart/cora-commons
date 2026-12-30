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
    await client.query(await readFile(`${liveDir}/migrations/${file}`, "utf8"));
    await client.query("insert into schema_migrations (name) values ($1)", [file]);
  }
  await client.query(
    `insert into player_state (owner_key, avatar_name, legend_name, membership_level)
     values ('syn-live-player', 'Synthetic', 'Synthetic', 'builder')`,
  );
  for (const file of ["029_build_offers.sql", "030_shared_record.sql", "031_shared_record_consent.sql"]) {
    await client.query(await readFile(new URL(file, releaseMigrations), "utf8"));
    await client.query("insert into schema_migrations (name) values ($1)", [file]);
  }
  await client.query(
    `insert into shared_record_rows (id, kind, by_name, added, event)
     values ('syn-legacy', 'claimed', 'Synthetic', now(), 'synthetic rollback row')`,
  );
  await client.query(
    `insert into shared_record_events (seq, event_id, consent, builder_name, status, piece_title, occurred_at)
     values (1, 'syn-event', 'yes', 'Synthetic', 'away', 'Synthetic piece', now())`,
  );
  const tables = await client.query(
    `select tablename from pg_tables where schemaname = 'public' and tablename in ('build_offers', 'shared_record_rows', 'shared_record_events', 'player_state') order by tablename`,
  );
  const seeded = await client.query(`select avatar_name from player_state where owner_key = 'syn-live-player'`);
  await client.end();
  assert.deepEqual(tables.rows.map((row) => row.tablename), ["build_offers", "player_state", "shared_record_events", "shared_record_rows"]);
  assert.equal(seeded.rows[0]?.avatar_name, "Synthetic");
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
  const kept = await client.query(`select event from shared_record_rows where id = 'syn-legacy'`);
  const player = await client.query(`select legend_name from player_state where owner_key = 'syn-live-player'`);
  await client.end();
  assert.equal(kept.rows[0]?.event, "synthetic rollback row");
  assert.equal(player.rows[0]?.legend_name, "Synthetic");
  console.log(JSON.stringify({ liveCommit, schema: "001-027 plus 029-031", routes: results, seededPlayer: "Synthetic" }, null, 2));
  console.log("rollback check: the earlier live app booted and served its routes");
} finally {
  if (child.pid) {
    try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); }
  }
}
