import assert from "node:assert/strict";
import { test } from "node:test";
import { FOUNDING_AI, foundingAiPlayers } from "./founders.ts";
import { flagMap } from "../../mechanics/registry.ts";

test("ten founding AI players are labeled and each has a flagged mechanic", () => {
  assert.equal(FOUNDING_AI.length, 10);
  const players = foundingAiPlayers();
  assert.equal(new Set(players.map((player) => player.marker)).size, 10);
  for (const player of players) {
    assert.match(player.label, /^AI · /);
    assert.equal(player.principles.length, 3);
    assert.ok(player.summary.length > 20);
    assert.equal(flagMap([])[player.flag], false);
  }
});
