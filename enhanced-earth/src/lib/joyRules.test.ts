import assert from "node:assert/strict";
import test from "node:test";
import {
  cleanJoyNote,
  cleanJoyPhoto,
  EXAMPLE_JOY_MARK,
  isJoyKind,
  joyEnhancementLift,
  joyGlow,
  roundJoyCell,
} from "./joyRules.ts";

test("joy kinds stay on the shared list", () => {
  assert.equal(isJoyKind("sunset"), true);
  assert.equal(isJoyKind("traffic"), false);
});

test("a joy note stays short and carries no contact details", () => {
  assert.equal(cleanJoyNote("  Sunset drum circle  "), "Sunset drum circle");
  assert.equal(cleanJoyNote("x"), null);
  assert.equal(cleanJoyNote("write me@example.com"), null);
});

test("approximate joy cells round to about one kilometer", () => {
  assert.deepEqual(roundJoyCell(9.7482, 99.9784), { lat: 9.75, lng: 99.98 });
  assert.deepEqual(roundJoyCell(-8.4104, 115.1886), { lat: -8.41, lng: 115.19 });
});

test("joy grows as people join, and the enhancement lift stays light", () => {
  assert.ok(joyGlow(3) > joyGlow(0));
  assert.equal(joyGlow(20), 1);
  assert.equal(joyEnhancementLift(3, 4), 5);
  assert.equal(joyEnhancementLift(20, 20), 8);
});

test("an optional joy photo must be a small image data URL", () => {
  assert.equal(cleanJoyPhoto(""), null);
  assert.equal(cleanJoyPhoto("data:image/jpeg;base64,abcd"), "data:image/jpeg;base64,abcd");
  assert.equal(cleanJoyPhoto("https://example.com/photo.jpg"), null);
  assert.match(EXAMPLE_JOY_MARK, /illustrative, not a real gathering/);
});
