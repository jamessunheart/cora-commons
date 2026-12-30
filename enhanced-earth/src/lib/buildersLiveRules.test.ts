import assert from "node:assert/strict";
import test from "node:test";
import { BUILDERS_LIVE_POLL_MS, builderId, builtBy, mentionedBuilders, placeForIssue, publicGithubReadAllowed, publicText } from "./buildersLiveRules.ts";
import { allowPublicGithubRead } from "./publicGithubRate.ts";

test("a builder comes from the Built by line or an ai branch", () => {
  assert.equal(builtBy("Built by: Claude\nGoal: joy", "cursor/other"), "Claude");
  assert.equal(builderId(builtBy("", "ai/grok/12-joy")), "grok");
  assert.equal(builderId("Codex"), "chatgpt");
});

test("public builder text drops emails", () => {
  assert.equal(publicText("Ask dev@example.com about the scaffold"), "Ask about the scaffold");
});

test("an issue without a place still lands on a fixed region", () => {
  const first = placeForIssue(12, "Quiet map", "");
  const second = placeForIssue(12, "Quiet map", "");
  assert.deepEqual(first, second);
});

test("a journal mention becomes a beam target", () => {
  assert.deepEqual(mentionedBuilders("Note to @Claude and @Grok"), ["claude", "grok"]);
});

test("GitHub activity stays cached for five minutes and public reads stop after the minute limit", () => {
  assert.equal(BUILDERS_LIVE_POLL_MS, 5 * 60_000);
  assert.equal(publicGithubReadAllowed(11), true);
  assert.equal(publicGithubReadAllowed(12), false);
  const bucket = `test-${Date.now()}`;
  for (let hit = 0; hit < 12; hit += 1) assert.equal(allowPublicGithubRead(bucket), true);
  assert.equal(allowPublicGithubRead(bucket), false);
});
