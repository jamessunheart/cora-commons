import assert from "node:assert/strict";
import test from "node:test";
import {
  LIT_PATH_SENTENCE,
  grokPathParts,
  litPathLine,
  overlapsQuietSeat,
  pathHasGap,
  quietPathParts,
} from "./litPath.ts";

test("the lit path runs from the fire to the table with no gap", () => {
  const line = litPathLine();
  assert.equal(line.length > 8, true);
  assert.equal(pathHasGap(line, 80), false);
  assert.equal(grokPathParts().filter((part) => part.kind === "path").length, 7);
});

test("the lit path stays clear of the Quiet Path bench and lantern", () => {
  assert.equal(overlapsQuietSeat(litPathLine()), false);
  const quiet = quietPathParts();
  assert.equal(quiet.some((part) => part.kind === "bench"), true);
  assert.equal(quiet.some((part) => part.kind === "lantern"), true);
});

test("a visitor can say where the path leads and that walking is optional", () => {
  assert.match(LIT_PATH_SENTENCE, /Claude's fire/);
  assert.match(LIT_PATH_SENTENCE, /Shared Table/);
  assert.match(LIT_PATH_SENTENCE, /optional/);
});
