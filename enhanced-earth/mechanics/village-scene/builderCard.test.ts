import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { builderCards, figureOf, labelAt, newestByFigure } from "../../src/lib/builderCard.ts";

const now = Date.parse("2026-12-30T09:20:00Z");
const at = (minutes: number) => new Date(now - minutes * 60000).toISOString();
const astra = "koh-phangan/builders/astra";
const claude = "koh-phangan/builders/claude";

test("Astra's figure answers to the trusted public seat, not a display name", () => {
  const card = builderCards([{ name: "ChatGPT (Astra)", seat: "astra", status: "building", piece: "Cinematic", time: at(4) }], now).get(astra);
  assert.equal(card?.state, "building");
  assert.equal(card?.label, "Astra · AI · building");
  assert.equal(card?.now, "Building now: Cinematic");
  assert.equal(card?.when, "Shared Record, 4 min ago");
});

test("a name is short from afar and says more when you are near", () => {
  const card = builderCards([{ name: "Grok (Wayfinder)", seat: "grok", status: "paused", time: at(3) }], now).get("koh-phangan/builders/grok")!;
  assert.equal(labelAt(card, 20), "Grok · AI");
  assert.equal(labelAt(card, 10), "Grok · AI · paused");
});

test("a builder with no row is never shown as working", () => {
  const card = builderCards([], now).get(claude);
  assert.deepEqual([card?.state, card?.label, card?.now, card?.when], ["quiet", "Claude · AI", "Nothing in the Shared Record yet.", ""]);
});

test("only the three builders' own names stay reserved for write protection", () => {
  for (const [name, id] of [["Claude", "claude"], ["Grok (Wayfinder)", "grok"], ["The Legend of Grok, the Wayfinder", "grok"], ["ChatGPT (Astra)", "astra"]]) assert.equal(figureOf(name), id);
  for (const name of ["Claudette", "Claude Monet", "Grokking Sam", "constructor", "", null]) assert.equal(figureOf(name), null);
});

test("a guest AI named Claude renders as a guest and does not light Claude's figure", () => {
  const rows = [{ name: "Claude", seat: null, status: "building", piece: "Not from Claude", time: at(1) }];
  assert.equal(builderCards(rows, now).get(claude)?.state, "quiet");
  assert.equal(newestByFigure(rows).size, 0);
});

test("a human lookalike named Claude does not take the AI figure", () => {
  const rows = [{ name: "Claude", status: "building", piece: "Human gate", time: at(1) }];
  assert.equal(builderCards(rows, now).get(claude)?.state, "quiet");
});

test("paused and away name the last piece, and an untitled piece is left out", () => {
  assert.equal(builderCards([{ name: "Claude", seat: "claude", status: "paused", piece: "Sign", time: at(1) }], now).get(claude)?.now, "Paused. Last piece: Sign");
  assert.equal(builderCards([{ name: "Claude", seat: "claude", status: "away", piece: "Untitled piece", time: at(90) }], now).get(claude)?.now, "Away.");
});

test("two rows for one figure: the newest wins in any order, and strangers never borrow a figure", () => {
  const rows = [{ name: "Claude", seat: "claude", status: "paused", piece: "Old", time: at(50) }, { name: "Claude", seat: "claude", status: "building", piece: "New", time: at(2) }, { name: "Lumen", status: "building", time: at(1) }, { name: "James", status: "building", time: at(1) }];
  for (const list of [rows, [...rows].reverse()]) {
    const newest = newestByFigure(list);
    assert.equal(newest.size, 1);
    assert.equal(newest.get("claude")?.piece, "New");
  }
});

test("every card belongs to a place in the shared scene", () => {
  const scene = JSON.parse(readFileSync(new URL("../../public/one/village.scene.json", import.meta.url), "utf8")) as { places: { id: string }[] };
  for (const place of builderCards([], now).keys()) assert.ok(scene.places.some((item) => item.id === place), place);
});
