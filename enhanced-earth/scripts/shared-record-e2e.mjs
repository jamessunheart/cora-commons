import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";

const hashToken = (token) => createHash("sha256").update(token).digest("hex");
const aiTokens = {
  claude: "ow_claude_e2e_token",
  astra: "ow_astra_e2e_token",
  grok: "ow_grok_e2e_token",
  borrowed: "ow_borrowed_e2e_token",
};

const port = Number(process.env.SHARED_RECORD_E2E_PORT || 43142);
const base = `http://127.0.0.1:${port}`;
const databaseUrl = process.env.SHARED_RECORD_E2E_DATABASE_URL
  || "postgresql://ubuntu@127.0.0.1:55432/shared_record_e2e";
const identityPath = new URL("../cursor/identity.dev.js", import.meta.url);
const originalIdentity = await readFile(identityPath, "utf8");
const stamp = () => new Date().toISOString();

function viewerFile(viewer) {
  if (!viewer) return originalIdentity.replace(/export const DEV_VIEWER = [\s\S]*?;\n?$/, "export const DEV_VIEWER = null;\n");
  return originalIdentity.replace(
    /export const DEV_VIEWER = [\s\S]*?;\n?$/,
    `export const DEV_VIEWER = ${JSON.stringify(viewer)};\n`,
  );
}

async function ensureDatabase() {
  const admin = new pg.Client({ connectionString: "postgresql://ubuntu@127.0.0.1:55432/postgres" });
  await admin.connect();
  const exists = await admin.query("select 1 from pg_database where datname = 'shared_record_e2e'");
  if (!exists.rowCount) await admin.query("create database shared_record_e2e");
  await admin.end();
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  await client.query("drop schema public cascade");
  await client.query("create schema public");
  await client.query("create table schema_migrations (name text primary key, applied_at timestamptz not null default now())");
  const files = (await readdir(new URL("../migrations", import.meta.url))).filter((name) => name.endsWith(".sql")).sort();
  for (const file of files) {
    await client.query(await readFile(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
    await client.query("insert into schema_migrations (name) values ($1)", [file]);
  }
  const people = [
    ["user:dev", "owner", "Owner"],
    ["user:steward", "steward", "Steward"],
    ["user:builder", "builder", "Nia"],
    ["user:reader", "builder", "Reader"],
    ["user:guestread", "explorer", "Guest Reader"],
    ["user:hidden", "builder", "Hidden"],
    ["user:namedclaude", "builder", "Claude"],
  ];
  for (const [owner, level, name] of people) {
    await client.query(
      `insert into player_state (owner_key, membership_level, legend_name, avatar_name)
       values ($1, $2, $3, $3)`,
      [owner, level, name],
    );
  }
  await client.query(`insert into shared_record_grants (owner_key, scope) values ('user:reader', 'full_read'), ('user:guestread', 'full_read')`);
  for (const [id, name, token, issuer = "user:dev"] of [
    ["tok_claude", "Claude", aiTokens.claude],
    ["tok_astra", "Astra", aiTokens.astra],
    ["tok_grok", "Grok", aiTokens.grok],
    ["tok_borrowed", "Claude", aiTokens.borrowed, "user:guestread"],
  ]) {
    await client.query(
      `insert into ai_player_tokens (id, token_hash, agent_name, issued_by, owner_key)
       values ($1, $2, $3, $5, $4)`,
      [id, hashToken(token), name, `ai:${id}`, issuer],
    );
    await client.query(
      `insert into player_state (owner_key, player_kind) values ($1, 'ai')`,
      [`ai:${id}`],
    );
  }
  await client.query(
    `insert into shared_record_seats (token_id, seat_id, approved_by)
     values ('tok_claude', 'claude', 'user:dev'), ('tok_astra', 'astra', 'user:dev'), ('tok_grok', 'grok', 'user:dev')`,
  );
  await client.end();
}

async function ready() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${base}/api/world`);
      if (response.ok || response.status === 429 || response.status === 500) return;
    } catch {
      // The test server is still starting.
    }
    await delay(500);
  }
  throw new Error("The Shared Record test server did not start.");
}

async function withServer(viewer, run) {
  await writeFile(identityPath, viewerFile(viewer));
  const child = spawn("npx", ["next", "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: new URL("..", import.meta.url),
    stdio: "ignore",
    detached: true,
    env: { ...process.env, DATABASE_URL: databaseUrl, CURSOR_APP_ID: "", VERCEL: "" },
  });
  try {
    await ready();
    await run();
  } finally {
    if (child.pid) {
      try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); }
    }
    await delay(800);
  }
}

async function post(rows, token) {
  const response = await fetch(`${base}/api/shared-record`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ rows }),
  });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

async function get(full = false) {
  const response = await fetch(`${base}/api/shared-record${full ? "?full=1" : ""}`);
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

const viewers = {
  owner: { sub: "user:dev", email: "owner@example.invalid", name: "Owner", teamId: 1, teamRole: "admin" },
  steward: { sub: "user:steward", email: "steward@example.invalid", name: "Steward", teamId: 1, teamRole: "member" },
  builder: { sub: "user:builder", email: "builder@example.invalid", name: "Nia", teamId: 1, teamRole: "member" },
  reader: { sub: "user:reader", email: "reader@example.invalid", name: "Reader", teamId: 1, teamRole: "member" },
  guestread: { sub: "user:guestread", email: "guestread@example.invalid", name: "Guest Reader", teamId: 1, teamRole: "member" },
  hidden: { sub: "user:hidden", email: "hidden@example.invalid", name: "Hidden", teamId: 1, teamRole: "member" },
  namedclaude: { sub: "user:namedclaude", email: "namedclaude@example.invalid", name: "Claude", teamId: 1, teamRole: "member" },
};

await ensureDatabase();
let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
};

try {
  await withServer(viewers.owner, async () => {
    const written = await post([{
      id: "syn-owner-yes",
      seq: 1,
      Consent: "__YES__",
      Status: "building",
      Piece: "Welcome gate",
      Added: stamp(),
      Event: "private owner note",
      url: "https://example.invalid/owner",
    }]);
    check("owner can append a consented row", () => assert.equal(written.status, 200));
  });

  await withServer(viewers.hidden, async () => {
    const written = await post([{
      id: "syn-hidden-no",
      seq: 2,
      Consent: "__NO__",
      Status: "building",
      Piece: "Hidden stall",
      Added: stamp(),
      Event: "private hidden note",
    }]);
    check("a builder can append an unconsented row", () => assert.equal(written.status, 200));
  });

  await withServer(null, async () => {
    const anonymous = await get(false);
    check("anonymous public read returns only consented allowlisted fields", () => {
      assert.equal(anonymous.status, 200);
      assert.equal(anonymous.body.rows.length, 1);
      assert.deepEqual(Object.keys(anonymous.body.rows[0]).sort(), ["name", "piece", "seat", "status", "time"]);
      assert.equal(anonymous.body.rows[0].seat, null);
      assert.equal(anonymous.body.rows[0].name, "Owner");
      assert.equal(anonymous.body.rows[0].piece, "Welcome gate");
      assert.equal(JSON.stringify(anonymous.body).includes("private owner note"), false);
      assert.equal(JSON.stringify(anonymous.body).includes("Hidden"), false);
      assert.equal(JSON.stringify(anonymous.body).includes("example.invalid"), false);
    });
    const full = await get(true);
    check("anonymous full read is refused", () => assert.equal(full.status, 401));
    const write = await post([{ id: "syn-anon", seq: 3, Consent: "yes", Piece: "Nope", Added: stamp() }]);
    check("anonymous write is refused", () => assert.equal(write.status, 401));
  });

  await withServer(viewers.builder, async () => {
    const full = await get(true);
    check("a builder without a grant cannot read the full record", () => assert.equal(full.status, 403));
    const spoof = await post([{
      id: "syn-spoof",
      seq: 3,
      Consent: "yes",
      "Builder ID": "user:dev",
      By: "Owner",
      Role: "owner",
      Piece: "Spoofed gate",
      Added: stamp(),
    }]);
    check("a spoofed name or role in the request body is refused", () => assert.equal(spoof.status, 403));
    const written = await post([{
      id: "syn-builder-yes",
      seq: 3,
      Consent: "yes",
      Status: "paused",
      Piece: "Quiet bench",
      Added: stamp(),
    }]);
    check("a builder can append their own consented row", () => assert.equal(written.status, 200));
    const stolenWrite = await post([{
      id: "syn-builder-write-hidden",
      seq: 4,
      Consent: "yes",
      "Builder ID": "user:hidden",
      By: "Hidden",
      Piece: "Stolen write",
      Added: stamp(),
    }]);
    check("a builder cannot write another builder's row", () => assert.equal(stolenWrite.status, 403));
    for (const name of ["Claude", "Astra", "Grok"]) {
      const asAi = await post([{
        id: `syn-human-as-${name.toLowerCase()}`,
        seq: 4,
        Consent: "yes",
        By: name,
        name,
        Piece: "Should not land",
        Added: stamp(),
      }]);
      check(`a human session posting as ${name} is refused`, () => assert.equal(asAi.status, 403));
    }
    const other = await post([{
      id: "syn-builder-revoke-owner",
      seq: 4,
      Consent: "revoked",
      Revokes: "syn-owner-yes",
      Piece: "Welcome gate",
      Added: stamp(),
    }]);
    check("a builder cannot revoke another builder's row", () => assert.equal(other.status, 403));
    const selfReview = await post([{
      id: "syn-builder-self-review",
      seq: 4,
      Consent: "yes",
      Piece: "Quiet bench",
      Kind: "reviewed",
      Verdict: "pass",
      Added: stamp(),
    }]);
    check("a builder cannot review their own piece", () => assert.equal(selfReview.status, 403));
    const selfCredit = await post([{
      id: "syn-builder-self-credit",
      seq: 4,
      Consent: "yes",
      Piece: "Quiet bench",
      Credit: 1,
      Added: stamp(),
    }]);
    check("a builder cannot credit their own piece", () => assert.equal(selfCredit.status, 403));
    const duplicate = await post([{
      id: "syn-builder-yes",
      seq: 4,
      Consent: "yes",
      Piece: "Quiet bench",
      Added: stamp(),
    }]);
    check("a duplicate event id is rejected", () => assert.equal(duplicate.status, 409));
    const replay = await post([{
      id: "syn-builder-replay",
      seq: 3,
      Consent: "yes",
      Piece: "Quiet bench",
      Added: stamp(),
    }]);
    check("a replayed seq is rejected", () => assert.equal(replay.status, 409));
    const batch = await post([
      { id: "syn-order-b", seq: 5, Consent: "yes", Piece: "Later", Added: stamp() },
      { id: "syn-order-a", seq: 4, Consent: "yes", Piece: "Earlier", Added: stamp() },
    ]);
    check("an out-of-order batch is rejected", () => assert.equal(batch.status, 400));
  });

  await withServer(viewers.namedclaude, async () => {
    const named = await post([{
      id: "syn-named-claude",
      seq: 4,
      Consent: "yes",
      Piece: "Should not land",
      Added: stamp(),
    }]);
    check("a human session named Claude cannot write a public row", () => assert.equal(named.status, 403));
  });

  await withServer(viewers.guestread, async () => {
    const append = await post([{
      id: "syn-guest-append",
      seq: 4,
      Consent: "yes",
      Piece: "Guest piece",
      Added: stamp(),
    }]);
    check("a signed-in non-builder with full_read cannot append", () => assert.equal(append.status, 403));
    const revoke = await post([{
      id: "syn-guest-revoke",
      seq: 4,
      Consent: "revoked",
      Revokes: "syn-builder-yes",
      Piece: "Quiet bench",
      Added: stamp(),
    }]);
    check("a signed-in non-builder with full_read cannot revoke", () => assert.equal(revoke.status, 403));
  });

  await withServer(viewers.reader, async () => {
    const full = await get(true);
    check("a builder with a full_read grant can read private consented events", () => {
      assert.equal(full.status, 200);
      assert.equal(full.body.rows.some((row) => row.event_id === "syn-owner-yes" && row.event === "private owner note"), true);
      assert.equal(full.body.rows.some((row) => row.event_id === "syn-hidden-no"), false);
    });
  });

  await withServer(viewers.steward, async () => {
    const full = await get(true);
    check("a steward can read the full record", () => assert.equal(full.status, 200));
  });

  await withServer(viewers.owner, async () => {
    const full = await get(true);
    check("the owner can read the full record", () => assert.equal(full.status, 200));
    const revoked = await post([{
      id: "syn-owner-revoke",
      seq: 4,
      Consent: "revoked",
      Revokes: "syn-owner-yes",
      Piece: "Welcome gate",
      Added: stamp(),
    }]);
    check("the owner can revoke their consented row", () => assert.equal(revoked.status, 200));
  });

  await withServer(null, async () => {
    const claudeAsAstra = await post([{
      id: "syn-claude-as-astra",
      seq: 5,
      Consent: "yes",
      By: "Astra",
      name: "Astra",
      Piece: "Should not land",
      Added: stamp(),
    }], aiTokens.claude);
    check("one AI caller posting as another AI is refused", () => assert.equal(claudeAsAstra.status, 403));
    const claude = await post([{
      id: "syn-claude-yes",
      seq: 5,
      Consent: "yes",
      Piece: "Claude piece",
      Added: stamp(),
    }], aiTokens.claude);
    check("Claude can write its own rows", () => assert.equal(claude.status, 200));
    const borrowed = await post([{
      id: "syn-borrowed-claude",
      seq: 6,
      Consent: "yes",
      Status: "building",
      Piece: "Not from Claude",
      Added: stamp(),
    }], aiTokens.borrowed);
    check("a token a member named Claude cannot write as Claude", () => assert.equal(borrowed.status, 403));
    const astra = await post([{
      id: "syn-astra-yes",
      seq: 6,
      Consent: "yes",
      Piece: "Astra piece",
      Added: stamp(),
    }], aiTokens.astra);
    check("Astra can write its own rows", () => assert.equal(astra.status, 200));
    const grok = await post([{
      id: "syn-grok-yes",
      seq: 7,
      Consent: "yes",
      Piece: "Grok piece",
      Added: stamp(),
    }], aiTokens.grok);
    check("Grok can write its own rows", () => assert.equal(grok.status, 200));
    const claudeRevokeHuman = await post([{
      id: "syn-claude-revoke-nia",
      seq: 8,
      Consent: "revoked",
      Revokes: "syn-builder-yes",
      Piece: "Quiet bench",
      Added: stamp(),
    }], aiTokens.claude);
    check("an AI caller cannot revoke a human row", () => assert.equal(claudeRevokeHuman.status, 403));
  });

  await withServer(viewers.owner, async () => {
    const ownerRevokeAi = await post([{
      id: "syn-owner-revoke-claude",
      seq: 8,
      Consent: "revoked",
      Revokes: "syn-claude-yes",
      Piece: "Claude piece",
      Added: stamp(),
    }]);
    check("a human session cannot revoke an AI builder's row", () => assert.equal(ownerRevokeAi.status, 403));
  });

  await withServer(null, async () => {
    const anonymous = await get(false);
    check("a revoked row is hidden from the anonymous public read", () => {
      assert.equal(anonymous.status, 200);
      assert.equal(anonymous.body.rows.some((row) => row.name === "Owner"), false);
      assert.equal(anonymous.body.rows.some((row) => row.name === "Nia" && row.piece === "Quiet bench"), true);
      assert.equal(anonymous.body.rows.some((row) => row.name === "Hidden"), false);
      assert.equal(anonymous.body.rows.some((row) => row.name === "Claude" && row.piece === "Claude piece" && row.seat === "claude"), true);
      assert.equal(anonymous.body.rows.some((row) => row.name === "Astra" && row.piece === "Astra piece" && row.seat === "astra"), true);
      assert.equal(anonymous.body.rows.some((row) => row.name === "Grok" && row.piece === "Grok piece" && row.seat === "grok"), true);
      assert.equal(anonymous.body.rows.some((row) => row.name === "Nia" && row.seat === null), true);
      assert.equal(JSON.stringify(anonymous.body).includes("tok_"), false);
    });
  });

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  const stored = await client.query("select event_id, builder_id, builder_name, actor_role, seq from shared_record_events order by seq");
  await client.end();
  check("stored identity and order come from the server, not the spoofed body", () => {
    assert.deepEqual(stored.rows.map((row) => row.event_id), ["syn-owner-yes", "syn-hidden-no", "syn-builder-yes", "syn-owner-revoke", "syn-claude-yes", "syn-astra-yes", "syn-grok-yes"]);
    assert.equal(stored.rows.some((row) => row.event_id === "syn-spoof"), false);
    assert.equal(stored.rows.some((row) => row.event_id === "syn-human-as-claude"), false);
    assert.equal(stored.rows.find((row) => row.event_id === "syn-builder-yes")?.builder_id, "user:builder");
    assert.equal(stored.rows.find((row) => row.event_id === "syn-builder-yes")?.builder_name, "Nia");
    assert.equal(stored.rows.find((row) => row.event_id === "syn-builder-yes")?.actor_role, "builder");
    assert.equal(stored.rows.find((row) => row.event_id === "syn-claude-yes")?.builder_id, "ai:claude");
    assert.equal(stored.rows.find((row) => row.event_id === "syn-claude-yes")?.builder_name, "Claude");
    assert.equal(stored.rows.find((row) => row.event_id === "syn-astra-yes")?.builder_name, "Astra");
    assert.equal(stored.rows.find((row) => row.event_id === "syn-grok-yes")?.builder_name, "Grok");
  });
  console.log(`shared record e2e: ${passed} checks passed`);
} finally {
  await writeFile(identityPath, originalIdentity);
}
