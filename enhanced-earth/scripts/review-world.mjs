import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const port = Number(process.env.REVIEW_PORT || 43140);
const base = `http://127.0.0.1:${port}`;
const identityPath = new URL("../cursor/identity.dev.js", import.meta.url);
const originalIdentity = await readFile(identityPath, "utf8");
const signedOutIdentity = originalIdentity.replace(/export const DEV_VIEWER = [\s\S]*?;\n?$/, "export const DEV_VIEWER = null;\n");

async function ready() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`${base}/api/world`);
      if (response.ok || response.status === 429 || response.status === 500) return response;
    } catch {
      // The test server is still starting.
    }
    await delay(500);
  }
  throw new Error("The review test server did not start.");
}

await writeFile(identityPath, signedOutIdentity);
const child = spawn("npx", ["next", "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
  cwd: new URL("..", import.meta.url),
  stdio: "ignore",
  detached: true,
  env: { ...process.env, DATABASE_URL: "" },
});

try {
  const started = await ready();
  const response = started.ok ? started : await fetch(`${base}/api/world`);
  const raw = await response.text();
  assert.equal(response.ok, true, raw);
  const body = JSON.parse(raw);
  assert.equal(body.signedIn, false);
  assert.equal(body.guest, false);
  const encoded = JSON.stringify(body.hosts ?? []);
  assert.equal(encoded.includes("shorekpg"), false);
  assert.equal(encoded.includes("lisbontable"), false);
  assert.equal(encoded.includes("baliretreat"), false);
  for (const host of body.hosts ?? []) {
    assert.equal(host.joinCode, null);
    assert.equal(Array.isArray(host.joined) && host.joined.length === 0, true);
  }
  for (const member of body.members ?? []) {
    if (member.example || member.ai) continue;
    assert.ok(member.name === "A Legend" || member.name === "A guest", member.name);
  }
  for (const mentor of body.mentors ?? []) {
    if (mentor.example || mentor.kind !== "human") continue;
    assert.equal(mentor.name, "Human mentor");
  }
  const claim = await fetch(`${base}/api/owner-claim`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.40" },
    body: JSON.stringify({ token: "c".repeat(43) }),
  });
  assert.equal(claim.status === 400 || claim.status === 409 || claim.status === 410, true);
  const admin = await fetch(`${base}/api/owner-claim-admin`, { headers: { "x-forwarded-for": "203.0.113.41" } });
  const adminText = await admin.text();
  assert.equal(adminText.includes("#claim="), false);
  assert.equal(adminText.includes("claimUrl"), false);
  let limited = false;
  for (let hit = 0; hit < 14; hit += 1) {
    const live = await fetch(`${base}/api/builders-live`, { headers: { "x-forwarded-for": "203.0.113.42" } });
    if (live.status === 429) limited = true;
  }
  assert.equal(limited, true);
  console.log("signed-out /api/world hides join codes, host member names, and human mentor names");
  const record = await fetch(`${base}/api/shared-record`);
  const recordBody = await record.json();
  assert.equal(record.ok, true);
  assert.equal(Array.isArray(recordBody.rows), true);
  for (const row of recordBody.rows) {
    assert.deepEqual(Object.keys(row).sort(), ["name", "piece", "seat", "status", "time"]);
    assert.equal(row.seat === null || row.seat === "claude" || row.seat === "astra" || row.seat === "grok", true);
    assert.equal(String(row.seat ?? "").includes("tok_"), false);
  }
  const full = await fetch(`${base}/api/shared-record?full=1`);
  assert.equal(full.status === 401 || full.status === 403, true);
  const originals = await fetch(`${base}/api/one-world-assets/gate.glb`);
  assert.equal(originals.status === 403 || originals.status === 404, true);
  console.log("anonymous Shared Record reads stay on the public allowlist");
} finally {
  if (child.pid) {
    try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); }
  }
  await writeFile(identityPath, originalIdentity);
}
