import assert from "node:assert/strict";
import test from "node:test";
import { lastCheck } from "../one/check.js";

// The whole path from GitHub's answer to the builder card, with a stand-in for GitHub and a database that lives only in memory.
const repo = "jamessunheart/cora-commons", user = { login: "jamessunheart" };
const url = `https://github.com/${repo}/pull/88`;
let head = "aaa1", status = { pulls: 200, reviews: 200 }, down = false;
const past = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();
const opened = past(60), checked = past(8);

globalThis.fetch = (async (input: string | URL | Request) => {
  const path = String(input);
  if (down) throw new Error("offline");
  const answer = (code: number, body: unknown) => new Response(code === 304 ? null : JSON.stringify(body), { status: code, headers: { etag: "e" } });
  if (path.includes("/pulls?")) return answer(status.pulls, [{ number: 88, user, title: "The builders talk", body: "", state: "open", merged_at: null, created_at: opened, html_url: url, head: { ref: "ai/claude/talk", sha: head, repo: { full_name: repo } } }]);
  if (path.includes("/reviews?")) return answer(status.reviews, [{ id: 1, user, commit_id: "aaa1", body: "Review by Astra: pass. Seen on a phone.", submitted_at: checked, html_url: `${url}#r1` }]);
  if (path.includes("/contents/")) return answer(404, {});
  return answer(200, []);
}) as typeof fetch;

async function card() {
  Object.assign(process.env, { NODE_ENV: "production" });
  const { sql } = await import("./db.ts");
  const { loadBuildersLive } = await import("./buildersLive.ts");
  Object.assign(globalThis, { buildersLiveSnap: undefined, buildersLiveAt: undefined });
  await sql(`update builders_live_cache set fetched_at = now() - interval '1 day' where cache_key = 'snapshot'`);
  return lastCheck("claude", (await loadBuildersLive(null)).village ?? [], Date.now());
}

test("what GitHub answered decides what the card may say", { skip: process.env.DATABASE_URL ? "needs the in-memory database" : false }, async () => {
  assert.equal((await card())?.state, "pass");
  status = { pulls: 304, reviews: 304 };
  assert.equal((await card())?.state, "pass", "GitHub says nothing changed");
  status = { pulls: 200, reviews: 403 };
  assert.equal((await card())?.state, "unknown", "an older kept copy of the reviews is not a pass");
  status = { pulls: 200, reviews: 404 };
  assert.equal((await card())?.state, "unknown", "missing reviews are not 'waiting'");
  status = { pulls: 403, reviews: 200 };
  assert.equal((await card())?.state, "unknown", "the newest version is not known");
  status = { pulls: 200, reviews: 200 };
  head = "bbb2";
  assert.equal((await card())?.state, "changed", "a new commit after the check");
  head = "aaa1";
  assert.equal((await card())?.state, "pass");
  down = true;
  assert.equal((await card())?.unread, true, "GitHub is out of reach");
});
