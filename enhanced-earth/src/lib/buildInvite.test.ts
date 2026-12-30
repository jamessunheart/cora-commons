import assert from "node:assert/strict";
import test from "node:test";
import {
  BUILD_CREDITS,
  INVITE_TITLE,
  buildInviteReceipt,
  builderNowLine,
  cleanBuildInvite,
  inviteEntry,
  inviteFlowMs,
  inviteLink,
  isPublicInviteHref,
  latestBuilderWork,
  PUBLIC_BUILDER_WORK,
  legendNameFromDraft,
  nextInviteStage,
  publicInviteView,
  skipInviteStage,
} from "./buildInvite.ts";

test("join and invite query both open the arrival flow", () => {
  assert.deepEqual(inviteEntry("/join", ""), { active: true, code: null });
  assert.deepEqual(inviteEntry("/join", "?invite=babc12345"), { active: true, code: "babc12345" });
  assert.deepEqual(inviteEntry("/", "?invite=babc12345"), { active: true, code: "babc12345" });
  assert.equal(inviteEntry("/", "").active, false);
  assert.equal(cleanBuildInvite("BABC12345"), "babc12345");
  assert.equal(cleanBuildInvite("nope"), null);
  assert.equal(inviteLink("https://example.test", "babc12345"), "https://example.test/join?invite=babc12345");
});

test("the arrival flow stays under 30 seconds and skip lands at the fire", () => {
  assert.equal(INVITE_TITLE, "One World - You've been invited to build");
  assert.equal(inviteFlowMs() < 30000, true);
  assert.equal(nextInviteStage("title"), "globe");
  assert.equal(nextInviteStage("globe"), "shore");
  assert.equal(nextInviteStage("shore"), "path");
  assert.equal(nextInviteStage("path"), "fire");
  assert.equal(skipInviteStage(), "fire");
});

test("a join receipt names the inviter and hides an email", () => {
  const receipt = buildInviteReceipt("babc12345", "River", "2026-12-30T00:00:00.000Z");
  assert.equal(receipt.kind, "build-invite-join");
  assert.equal(receipt.inviterName, "River");
  assert.equal(publicInviteView("babc12345", "River <river@example.com>").inviterName, "River");
  assert.equal(legendNameFromDraft("River"), "The Legend of River");
  assert.equal(legendNameFromDraft("The Legend of River"), "The Legend of River");
});

test("being built now names the latest contribution and waits only when there is none", () => {
  const now = Date.parse("2026-12-30T12:00:00.000Z");
  const latest = latestBuilderWork("claude", [
    { builderId: "claude", summary: "Tide Line patch", at: "2026-12-30T04:00:00.000Z" },
    { builderId: "human", summary: "Quest list", at: "2026-12-30T05:00:00.000Z" },
  ]);
  assert.equal(builderNowLine("Claude", latest?.summary ?? null, latest?.at ?? null, now), "Claude, Tide Line patch, today");
  assert.equal(builderNowLine("ChatGPT / Codex", null, null, now), "ChatGPT / Codex · waiting");
  const shared = latestBuilderWork("claude", PUBLIC_BUILDER_WORK);
  assert.equal(builderNowLine("Claude", shared?.summary ?? null, shared?.at ?? null, now), "Claude, World Tree patch, today");
  const mapped = latestBuilderWork("chatgpt", PUBLIC_BUILDER_WORK);
  assert.equal(builderNowLine("Astra (ChatGPT)", mapped?.summary ?? null, mapped?.at ?? null, now), "Astra (ChatGPT), Koh Phangan map data, today");
});

test("the build site credits stay public and quest links stay on GitHub", () => {
  assert.deepEqual([...BUILD_CREDITS], ["Grok", "Claude", "Astra/ChatGPT Unreal build", "Human builders"]);
  assert.equal(isPublicInviteHref("https://github.com/jamessunheart/cora-commons/issues/12"), true);
  assert.equal(isPublicInviteHref("/join?invite=babc12345"), true);
  assert.equal(isPublicInviteHref("https://app.notion.com/p/4462ebcca1358181a8f9fc8f00e1efca"), false);
});
