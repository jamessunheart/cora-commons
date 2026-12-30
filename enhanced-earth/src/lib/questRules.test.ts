import assert from "node:assert/strict";
import test from "node:test";
import {
  builderOwnerKey,
  isPublicIssueUrl,
  isQuestLabel,
  placeForQuest,
  questCompleted,
  questIssueUrl,
  questReward,
  QUEST_POLL_MS,
} from "./questRules.ts";

const hosts = [
  {
    id: "host-shore",
    name: "Example host · Koh Phangan shore",
    joinCode: "shorekpg",
    regionLabel: "Koh Phangan, Thailand",
    lat: 9.748,
    lng: 99.978,
  },
];

test("only one-world or ai-build issues become quests", () => {
  assert.equal(isQuestLabel(["one-world"]), true);
  assert.equal(isQuestLabel(["ai-build", "bug"]), true);
  assert.equal(isQuestLabel(["agent-ready"]), false);
});

test("a quest reward stays an illustrative point count", () => {
  assert.equal(questReward("Reward: 18 points"), 18);
  assert.equal(questReward("No reward line"), 12);
  assert.equal(questReward("Reward: 90"), 40);
});

test("a quest lands on the named host", () => {
  const place = placeForQuest(8, "Joy at the shore", "Meet at shorekpg", hosts);
  assert.equal(place.hostId, "host-shore");
  assert.equal(place.lat, 9.748);
});

test("a quest completes only when the issue closes through a merged pull request", () => {
  assert.equal(questCompleted({ issueClosed: true, merged: true, referencesIssue: true }), true);
  assert.equal(questCompleted({ issueClosed: true, merged: false, referencesIssue: true }), false);
  assert.equal(questCompleted({ issueClosed: false, merged: true, referencesIssue: true }), false);
});

test("take this quest links only to the public issue", () => {
  assert.equal(isPublicIssueUrl(questIssueUrl(12), 12), true);
  assert.equal(isPublicIssueUrl("https://example.com/issues/12", 12), false);
  assert.equal(builderOwnerKey("grok"), "ai:grok-wayfinder");
});

test("real quests reuse one GitHub poll for five minutes", () => {
  assert.equal(QUEST_POLL_MS, 5 * 60_000);
});
