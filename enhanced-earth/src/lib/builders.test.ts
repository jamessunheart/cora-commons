import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BUILDER_MERGE_CREDITS,
  canSupportProposal,
  cleanMechanicLink,
  cleanMechanicSummary,
  cleanMechanicTitle,
  isGuildRole,
  nextMechanicStatus,
} from "./builderRules.ts";
import { flagMap, isMechanicFlag } from "../../mechanics/registry.ts";

test("guild roles are the three co-creator crafts", () => {
  assert.equal(isGuildRole("designer"), true);
  assert.equal(isGuildRole("world-builder"), true);
  assert.equal(isGuildRole("ai-builder"), true);
  assert.equal(isGuildRole("steward"), false);
});

test("a mechanic proposal needs a short title and summary", () => {
  assert.equal(cleanMechanicTitle("Hi"), null);
  assert.equal(cleanMechanicTitle("Hall glow"), "Hall glow");
  assert.equal(cleanMechanicSummary("Short"), null);
  assert.equal(cleanMechanicSummary("Mark the Hall of Builders with a gold glow."), "Mark the Hall of Builders with a gold glow.");
});

test("a test link stays inside cora-commons or a branch name", () => {
  assert.equal(
    cleanMechanicLink("https://github.com/jamessunheart/cora-commons/pull/12"),
    "https://github.com/jamessunheart/cora-commons/pull/12",
  );
  assert.equal(
    cleanMechanicLink("https://github.com/jamessunheart/cora-commons/tree/cursor/hall-glow"),
    "https://github.com/jamessunheart/cora-commons/tree/cursor/hall-glow",
  );
  assert.equal(cleanMechanicLink("cursor/hall-glow"), "cursor/hall-glow");
  assert.equal(cleanMechanicLink("https://example.com/pull/1"), null);
  assert.equal(cleanMechanicLink("javascript:alert(1)"), null);
});

test("a builder cannot support their own proposal, and the loop advances in order", () => {
  assert.equal(canSupportProposal("a", "a"), false);
  assert.equal(canSupportProposal("a", "b"), true);
  assert.equal(nextMechanicStatus("proposed", "support", 1), "supported");
  assert.equal(nextMechanicStatus("supported", "test", 1), "testing");
  assert.equal(nextMechanicStatus("testing", "playtest", 1), "playtest");
  assert.equal(nextMechanicStatus("playtest", "submit", 1), "review");
  assert.equal(nextMechanicStatus("review", "approve", 1), "approved");
  assert.equal(nextMechanicStatus("approved", "merge", 1), "merged");
  assert.equal(nextMechanicStatus("proposed", "merge", 0), null);
  assert.equal(BUILDER_MERGE_CREDITS, 12);
});

test("registered mechanic flags start off", () => {
  assert.equal(isMechanicFlag("hall-glow"), true);
  assert.equal(isMechanicFlag("unknown"), false);
  assert.equal(flagMap([])["hall-glow"], false);
  assert.equal(flagMap([])["lanes-workbooks"], false);
  assert.equal(flagMap([{ flag: "hall-glow", enabled: true }])["hall-glow"], true);
});
