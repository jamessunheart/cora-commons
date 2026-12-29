import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const port = 43125;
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
  console.log("signed-out /api/world hides join codes and host member names");
} finally {
  if (child.pid) {
    try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); }
  }
  await writeFile(identityPath, originalIdentity);
}
