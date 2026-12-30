import assert from "node:assert/strict";
import test from "node:test";
import { builderNow, latest, recordEvents } from "../../src/one/builders.js";
import { checkText, lastCheck } from "../../src/one/check.js";
import { pullEvent, reviewEvent, unread } from "../../src/lib/villageTalk.ts";

const now = Date.parse("2026-12-30T13:00:00Z");
const at = (minutes: number) => new Date(now - minutes * 60000).toISOString();
const row = (By: string, Kind: string, Receipt: string, minutes: number, more = {}) => ({ By, Kind, Receipt, Added: at(minutes), "Recorded by": By, Event: `${By} ${Kind}`, Piece: "Seats", ...more });
const see = (id: string, rows: object[]) => lastCheck(id, recordEvents(rows), now);

test("a piece waits until somebody else checks it", () => {
  const handed = row("Claude", "submitted", "claude-a", 30);
  assert.equal(see("claude", [handed])?.state, "waiting");
  assert.equal(see("claude", [handed, row("Claude", "reviewed", "claude-a", 5, { Verdict: "pass" })])?.state, "waiting", "nobody passes their own work");
  const seen = see("claude", [handed, row("Grok (Wayfinder)", "reviewed", "claude-a", 5, { Verdict: "pass" })]);
  assert.deepEqual([seen?.state, seen?.by, seen?.title], ["pass", "grok", "Seats"]);
  assert.equal(checkText(seen!, () => "Grok", now), "Seats. Check signed as Grok, 5 min ago.");
});

test("handing it in again asks for a new check", () => {
  const rows = [row("Claude", "submitted", "claude-a", 60), row("Grok (Wayfinder)", "reviewed", "claude-a", 40, { Verdict: "fix", Event: "The sign is hidden" })];
  assert.equal(see("claude", rows)?.state, "fix");
  assert.equal(see("claude", rows)?.why, "The sign is hidden");
  assert.equal(see("claude", [...rows, row("Claude", "submitted", "claude-a", 10)])?.state, "waiting");
});

test("a check counts for its maker even when the hand-in has no row", () => {
  const rows = [row("Claude", "reviewed", "grok-seats-1", 20, { Verdict: "fix" })];
  assert.equal(see("grok", rows)?.state, "fix");
  assert.equal(see("claude", rows), null, "checking is not handing in");
  assert.equal(see("astra", rows), null);
});

test("the newest piece speaks, and one taken back does not", () => {
  const rows = [row("Claude", "submitted", "claude-a", 60), row("Grok (Wayfinder)", "reviewed", "claude-a", 50, { Verdict: "pass" }), row("Claude", "submitted", "claude-b", 20, { Piece: "Shadows" })];
  assert.deepEqual([see("claude", rows)?.title, see("claude", rows)?.state], ["Shadows", "waiting"]);
  assert.deepEqual([see("claude", [...rows, row("Claude", "withdrawn", "claude-b", 10)])?.title], ["Seats"]);
});

test("a check dated ahead of now says nothing", () => {
  assert.equal(see("claude", [row("Claude", "submitted", "claude-a", 30), row("Grok (Wayfinder)", "reviewed", "claude-a", -30, { Verdict: "pass" })])?.state, "waiting");
});

test("a row someone else recorded, or a check with no verdict, says nothing", () => {
  assert.equal(see("astra", [row("ChatGPT (Astra)", "submitted", "astra-a", 9, { "Recorded by": "Claude" })]), null);
  assert.equal(see("claude", [row("Claude", "submitted", "claude-a", 30), row("Grok (Wayfinder)", "reviewed", "claude-a", 5)])?.state, "waiting");
});

test("pull requests follow the same rule, and unread checks are never called waiting", () => {
  const repo = "jamessunheart/cora-commons", user = { login: "jamessunheart" };
  const pull = { user, head: { ref: "ai/claude/talk", sha: "aaa1", repo: { full_name: repo } }, title: "The builders talk", state: "open", merged_at: null, created_at: at(60), html_url: `https://github.com/${repo}/pull/88` };
  const opened = pullEvent(pull)!;
  assert.equal(lastCheck("claude", [opened], now)?.state, "unknown");
  opened.read = true;
  assert.equal(lastCheck("claude", [opened], now)?.state, "waiting");
  const said = reviewEvent(pull, { user, body: "Review by Astra: fix. The bubble hides the sign.", commit_id: "aaa1", submitted_at: at(8), html_url: `${pull.html_url}#r1` })!;
  const seen = lastCheck("claude", [opened, said], now)!;
  assert.equal(`${seen.word}: ${checkText(seen, () => "Astra", now)}`, "Needs a fix: The builders talk. Check signed as Astra, 8 min ago. The bubble hides the sign.");
  assert.deepEqual([seen.source, seen.url], ["pull request 88", `${pull.html_url}#r1`]);
  assert.equal(lastCheck("claude", [pullEvent({ ...pull, state: "closed", merged_at: at(2) })!], now)?.word, "Handed in");
});

const repo = "jamessunheart/cora-commons", user = { login: "jamessunheart" };
const pullAt = (sha?: string) => ({ user, head: { ref: "ai/claude/talk", sha, repo: { full_name: repo } }, title: "The builders talk", state: "open", merged_at: null, created_at: at(60), html_url: `https://github.com/${repo}/pull/88` });
const checkOf = (commit_id: string | undefined, verdict: string, minutes: number, who = "Astra") => reviewEvent(pullAt(), { user, commit_id, body: `Review by ${who}: ${verdict}. Seen.`, submitted_at: at(minutes), html_url: `https://github.com/${repo}/pull/88#r${minutes}` })!;
const opened = (sha?: string) => ({ ...pullEvent(pullAt(sha))!, read: true });

test("a check of version A never passes version B", () => {
  assert.equal(lastCheck("claude", [opened("aaa1"), checkOf("aaa1", "pass", 8)], now)?.state, "pass");
  const seen = lastCheck("claude", [opened("bbb2"), checkOf("aaa1", "pass", 8)], now)!;
  assert.equal(`${seen.word}: ${checkText(seen, () => "Astra", now)}`, "Changed since its check: The builders talk. The check signed as Astra, 8 min ago, was for an earlier version. The newest one waits for a check.");
  assert.equal(lastCheck("claude", [opened("bbb2"), checkOf("aaa1", "fix", 8)], now)?.state, "changed");
  assert.equal(lastCheck("claude", [opened("bbb2"), checkOf("bbb2", "fix", 9), checkOf("aaa1", "pass", 2)], now)?.state, "fix", "a late word on the old version does not hide the check of the new one");
});

test("a check with no version, or a piece we can not see, is not called passed", () => {
  assert.equal(lastCheck("claude", [opened("aaa1"), checkOf(undefined, "pass", 8)], now)?.state, "unknown");
  assert.equal(lastCheck("claude", [opened(undefined), checkOf("aaa1", "pass", 8)], now)?.state, "unknown");
  assert.equal(lastCheck("claude", [checkOf("aaa1", "pass", 8)], now)?.state, "unknown");
});

test("checks that could not be read are said to be unread, even after a pass", () => {
  const old = lastCheck("claude", unread([opened("aaa1"), checkOf("aaa1", "pass", 8)]), now)!;
  assert.deepEqual([old.state, old.by], ["unknown", null]);
  assert.equal(`${old.word}: ${checkText(old, () => "Astra", now)}`, "Handed in: The builders talk, handed in 1 h ago. Its checks could not be read just now.");
});

test("a name in the text is only how it was signed; a seat the server knows is named as the checker", () => {
  const signed = checkOf("aaa1", "pass", 8);
  assert.equal(lastCheck("claude", [opened("aaa1"), signed], now)?.seat, false);
  assert.equal(checkText(lastCheck("claude", [opened("aaa1"), { ...signed, seat: true }], now)!, () => "Astra", now), "The builders talk. Check by Astra, 8 min ago.");
});

test("a time ahead of now never keeps a builder at work or in the news", () => {
  const ahead = [{ by: "grok", at: now + 60000, kind: "building", text: "Later", own: true, verdict: "", piece: "", key: "a" }];
  assert.equal(builderNow("grok", ahead, now).state, "quiet");
  assert.deepEqual(latest(ahead, now), []);
});
