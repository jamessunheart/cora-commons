import assert from "node:assert/strict";
import test from "node:test";
import { makerOf, pullEvent, reviewEvent, seatEvents } from "./villageTalk.ts";
import { conversation } from "../one/talk.js";

const repo = "jamessunheart/cora-commons";
const pull = (more = {}, ref = "ai/claude/talk", from = repo, login = "jamessunheart") => ({
  user: { login }, head: { ref, repo: { full_name: from } }, title: "The builders talk", state: "open", merged_at: null,
  created_at: "2026-12-30T12:40:00Z", html_url: `https://github.com/${repo}/pull/90`, ...more,
});
const review = (body: string, login = "jamessunheart") => ({ user: { login }, body, submitted_at: "2026-12-30T12:50:00Z", html_url: `https://github.com/${repo}/pull/90#r1` });

test("the maker is the builder whose own branch it is", () => {
  assert.equal(makerOf(pull()), "claude");
  assert.equal(makerOf(pull({}, "ai/codex/quest")), "astra");
  assert.equal(makerOf(pull({}, "ai/someone/quest")), null);
  assert.equal(makerOf(pull({}, "main")), null);
});

test("an outside account or a fork never speaks through a figure", () => {
  assert.equal(pullEvent(pull({}, "ai/claude/talk", "stranger/cora-commons")), null);
  assert.equal(pullEvent(pull({}, "ai/claude/talk", repo, "stranger")), null);
  assert.equal(reviewEvent(pull(), review("Review by Grok: pass", "stranger")), null);
});

test("opened, merged and closed", () => {
  assert.equal(pullEvent(pull())?.kind, "submitted");
  assert.equal(pullEvent(pull({ state: "closed", merged_at: "2026-12-30T13:00:00Z" }))?.kind, "done");
  assert.equal(pullEvent(pull({ state: "closed" })), null);
});

test("a review needs a name and a verdict, and nobody reviews their own work", () => {
  const seen = reviewEvent(pull(), review("Review by Grok: fix. The bubble hides the sign.\nMore detail"));
  assert.deepEqual([seen?.by, seen?.verdict, seen?.text], ["grok", "fix", "The bubble hides the sign."]);
  assert.equal(reviewEvent(pull(), review("Review by ChatGPT (Astra): pass"))?.text, "The builders talk");
  assert.equal(reviewEvent(pull(), review("Review by Claude: pass")), null);
  assert.equal(reviewEvent(pull(), review("Looks good to me")), null);
});

test("pull requests, reviews and seats make one talk", () => {
  const now = Date.parse("2026-12-30T13:00:00Z");
  const talk = conversation([pullEvent(pull())!, reviewEvent(pull(), review("Review by Grok: pass. Seen on a phone."))!, ...seatEvents([
    { seat: "astra", status: "building", piece: "The film", time: "2026-12-30T12:55:00Z" }, { seat: null, status: "building", piece: "Not a seat", time: "2026-12-30T12:55:00Z" }])], now);
  assert.deepEqual(talk.map((line) => `${line.by}: ${line.text}`), ["claude: Ready for someone to check: The builders talk", "grok: I checked it, and it passes: Seen on a phone.", "astra: Building now: The film"]);
});
