import assert from "node:assert/strict";
import test from "node:test";
import { GIFTS, OFFER_MAX, cleanWords, giftOf, realWork } from "./gifts.ts";

test("every gift has one first step that needs no other account", () => {
  assert.equal(new Set(GIFTS.map((gift) => gift.kind)).size, GIFTS.length);
  for (const gift of GIFTS) {
    assert.equal(gift.step.length > 20 && gift.step.length < 120, true, gift.kind);
    assert.equal(/github|sign in|email|https?:/i.test(gift.step), false, gift.kind);
  }
});

test("an unknown gift or empty words are turned away", () => {
  assert.equal(giftOf("walk")?.kind, "walk");
  assert.equal(giftOf("admin"), null);
  assert.equal(giftOf(undefined), null);
  assert.equal(cleanWords("  "), null);
  assert.equal(cleanWords(42), null);
});

test("words are kept short, and email addresses are taken out", () => {
  assert.equal(cleanWords("I make lanterns, me@example.com  today"), "I make lanterns, today");
  assert.equal(cleanWords("a".repeat(900))?.length, OFFER_MAX);
});

test("an open call for help is never shown as work being done", () => {
  assert.deepEqual(realWork([{ kind: "issue", summary: "Need" }, { kind: "pull", summary: "Fix" }, { summary: "Patch" }]).map((item) => item.summary), ["Fix", "Patch"]);
});
