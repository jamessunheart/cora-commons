import assert from "node:assert/strict";
import test from "node:test";
import { REST_SECONDS, TALK_HOURS, WALK_SECONDS, conversation, roundAt, sayFor, startRounds, tidy } from "../../src/one/talk.js";

const now = Date.parse("2026-12-30T12:30:00Z");
const ago = (minutes: number) => now - minutes * 60000;

test("the talk uses each builder's newest work and newest status, oldest first", () => {
  const talk = conversation([
    { by: "claude", at: ago(90), kind: "submitted", text: "Old piece" },
    { by: "claude", at: ago(60), kind: "submitted", text: "Builder cards" },
    { by: "grok", at: ago(30), kind: "paused", text: "Grok paused: Cards are in (653a0bd), awaiting reviews · Dec 30 6:54 PM Thailand" },
    { by: "claude", at: ago(5), kind: "reviewed", verdict: "fix", text: "Review: a rotation can lose the seat" },
  ], now);
  assert.deepEqual(talk.map((line) => line.by), ["grok", "claude"]);
  assert.equal(talk[0].text, "Paused: Cards are in, awaiting reviews");
  assert.equal(talk[1].text, "Checked, and it needs a fix: A rotation can lose the seat");
});

test("nothing is said without a recent written word by that builder", () => {
  assert.deepEqual(conversation([], now), []);
  assert.deepEqual(conversation([{ by: "grok", at: now - (TALK_HOURS + 1) * 3600000, kind: "submitted", text: "Yesterday" }], now), []);
  assert.deepEqual(conversation([{ by: "grok", at: ago(1), kind: "submitted", text: "Written by someone else", own: false }], now), []);
  assert.deepEqual(conversation([{ by: "stranger", at: ago(1), kind: "submitted", text: "Hello" }], now), []);
  assert.deepEqual(conversation([{ by: "grok", at: ago(1), kind: "asked", text: "A request" }], now), []);
  assert.deepEqual(conversation([{ by: "grok", at: ago(1), kind: "submitted", text: "  " }], now), []);
});

test("a time ahead of now is not shown, and every line names its source", () => {
  assert.deepEqual(conversation([{ by: "grok", at: now + 1000, kind: "building", text: "From the future" }], now), []);
  const talk = conversation([{ by: "grok", at: ago(2), kind: "building", text: "Two minutes ago" }, { by: "claude", at: ago(9), kind: "submitted", text: "Talk", url: "https://github.com/jamessunheart/cora-commons/pull/88" }], now);
  assert.deepEqual(talk.map((line) => [line.by, line.source, line.at]), [["claude", "pull request 88", ago(9)], ["grok", "Shared Record", ago(2)]]);
});

test("a long line is cut at a whole word", () => {
  const cut = tidy("word ".repeat(60));
  assert.ok(cut.length <= 151 && cut.endsWith("word…"));
});

test("a round is walk, each line, then rest", () => {
  const lines = [{ text: "one" }, { text: "two words" }];
  assert.equal(roundAt(lines, 0).phase, "walk");
  assert.deepEqual(roundAt(lines, WALK_SECONDS), { phase: "say", line: 0 });
  assert.deepEqual(roundAt(lines, WALK_SECONDS + sayFor("one")), { phase: "say", line: 1 });
  const end = WALK_SECONDS + sayFor("one") + sayFor("two words");
  assert.equal(roundAt(lines, end).phase, "rest");
  assert.equal(roundAt(lines, end).over, false);
  assert.equal(roundAt(lines, end + REST_SECONDS).over, true);
  assert.equal(roundAt([], 3).phase, "rest");
});

test("the figures gather, speak one at a time, go back, and wait while a meeting is on", () => {
  let t = 0, busy = false;
  const calls: string[] = [], said: (string | null)[] = [];
  const figures = { all: { claude: {}, grok: {}, astra: {} }, gather: (ids: string[] | null) => calls.push(ids ? ids.join("+") : "home"), speak: (id: string, on: boolean) => { if (on) calls.push(`${id} speaks`); } };
  const lines = [{ by: "claude", text: "Ready" }, { by: "grok", text: "Pass" }];
  const rounds = startRounds({ figures, fire: { x: 0, z: 0 }, lines: () => lines, onLine: (line: { text: string } | null) => said.push(line ? line.text : null), hold: () => busy, clock: () => t, first: 0 });
  for (; t < 30; t += 0.25) rounds.tick();
  assert.deepEqual(calls, ["claude+grok", "claude speaks", "grok speaks", "home"]);
  assert.deepEqual(said, ["Ready", "Pass", null]);
  for (; t < 200; t += 0.25) rounds.tick();
  assert.deepEqual(said, ["Ready", "Pass", null], "an old line is not told again as if it were new");
  lines.push({ by: "astra", text: "New" });
  for (; t < 230; t += 0.25) rounds.tick();
  assert.deepEqual(said, ["Ready", "Pass", null, "New", null]);
  calls.length = 0;
  rounds.begin(); rounds.tick(); t += WALK_SECONDS; rounds.tick();
  assert.equal(said.at(-1), "Ready");
  busy = true; rounds.tick();
  assert.equal(said.at(-1), null);
  assert.equal(rounds.talking(), false);
  const count = calls.length; t += 5; rounds.tick();
  assert.equal(calls.length, count);
});
