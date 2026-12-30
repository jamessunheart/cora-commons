import assert from "node:assert/strict";
import { test } from "node:test";
import { SHARED_RECORD } from "../../src/lib/sharedRecord.ts";
import { onBeach, shoreLandmarks } from "../../src/lib/shoreRules.ts";
import { TREE_PLACE, TREE_SLOTS, mechanic, treeCount, treeItems, treeShape, worldTreeOn, type TreeEvent } from "./index.ts";

const claim: TreeEvent = { seq: 1, receipt_id: "r1", kind: "claimed", by: "Maker", by_type: "ai", title: "Work", consent: true };
const submit: TreeEvent = { seq: 2, receipt_id: "r1", kind: "submitted", by: "Maker", by_type: "ai", evidence: "v1" };
const pass: TreeEvent = { seq: 3, receipt_id: "r1", kind: "reviewed", by: "Other", by_type: "human", evidence: "v1", verdict: "pass" };
const stage = (events: TreeEvent[], sure?: Set<string>) => treeItems(events, sure)[0]?.stage;

test("the World Tree stays off until its feature flag is on", () => {
  assert.equal(mechanic.defaultEnabled, false);
  assert.equal(worldTreeOn({}), false);
  assert.equal(worldTreeOn({ [mechanic.flag]: true }), true);
});

test("a claim alone shows nothing, and submitted work is a bud", () => {
  assert.equal(stage([claim]), undefined);
  assert.equal(stage([claim, submit]), "bud");
});

test("only a review the server confirmed as independent makes a leaf", () => {
  assert.equal(stage([claim, submit, pass]), "opening");
  assert.equal(stage([claim, submit, pass], new Set(["r1"])), "leaf");
});

test("nobody opens their own bud, even if the ID is marked independent", () => {
  assert.equal(stage([claim, submit, { ...pass, by: "Maker" }], new Set(["r1"])), "bud");
});

test("a review of a different version changes nothing, and a fix can be repaired", () => {
  assert.equal(stage([claim, submit, { ...pass, evidence: "v2" }]), "bud");
  const fix: TreeEvent = { ...pass, verdict: "fix" };
  assert.equal(stage([claim, submit, fix]), "bud");
  assert.equal(stage([claim, submit, fix, { ...submit, seq: 4, evidence: "v2" }, { ...pass, seq: 5, evidence: "v2" }]), "opening");
});

test("no consent, or a withdrawal, leaves nothing on the tree", () => {
  assert.equal(stage([{ ...claim, consent: false }, submit]), undefined);
  assert.equal(stage([claim, submit, pass, { ...claim, seq: 4, kind: "withdrawn" }]), undefined);
  assert.equal(stage([claim, submit, pass, { ...claim, seq: 4, kind: "revoked", by: "Other" }]), "opening");
});

test("sequence decides the order, not the order of arrival", () => {
  assert.equal(stage([pass, submit, claim]), "opening");
});

test("leaves keep their place, and the newest 24 are shown", () => {
  const many = Array.from({ length: 30 }, (_, i) => [
    { ...claim, seq: i * 2, receipt_id: `r${i}` },
    { ...submit, seq: i * 2 + 1, receipt_id: `r${i}` },
  ]).flat();
  const all = treeItems(many);
  assert.equal(all.length, TREE_SLOTS);
  assert.equal(new Set(all.map((item) => item.slot)).size, TREE_SLOTS);
  assert.equal(all[0].receipt_id, "r29");
  const before = treeItems(many.slice(0, 20)).find((item) => item.receipt_id === "r7")!.slot;
  assert.equal(all.find((item) => item.receipt_id === "r7")!.slot, before);
});

test("the tree has a tip for every slot and stands on clear sand", () => {
  assert.equal(treeShape().tips.length, TREE_SLOTS);
  assert.ok(onBeach(TREE_PLACE.x, TREE_PLACE.z));
  const land = shoreLandmarks();
  for (const spot of [land.welcome, land.fire, land.table, ...land.path, ...land.quiet]) {
    assert.ok(Math.hypot(spot.x - TREE_PLACE.x, spot.z - TREE_PLACE.z) > 1.2);
  }
});

test("the dated copy of the shared record claims no leaf", () => {
  const items = treeItems(SHARED_RECORD.events);
  assert.equal(items.some((item) => item.stage === "leaf"), false);
  assert.equal(treeCount(items), "0 leaves · 1 opening · 2 buds");
});
