import assert from "node:assert/strict";
import test from "node:test";
import {
  avatarNameFromLegend,
  canGenerateBuilderInvite,
  cleanBuilderInvite,
  firstPathStep,
  foundingFiveOpen,
  founderById,
} from "./firstPathRules.ts";

test("Founding 5 stays open only for the first five human members", () => {
  assert.equal(foundingFiveOpen(0), true);
  assert.equal(foundingFiveOpen(4), true);
  assert.equal(foundingFiveOpen(5), false);
});

test("only a signed-in member can generate a builder invite", () => {
  assert.equal(canGenerateBuilderInvite({ signedIn: true, member: true }), true);
  assert.equal(canGenerateBuilderInvite({ signedIn: false, member: true }), false);
  assert.equal(canGenerateBuilderInvite({ signedIn: true, member: false }), false);
});

test("builder invite codes stay short and lowercase", () => {
  assert.equal(cleanBuilderInvite("Ab12Cd34"), "ab12cd34");
  assert.equal(cleanBuilderInvite("no"), null);
  assert.equal(cleanBuilderInvite("has space"), null);
});

test("the legend name becomes the avatar that lights up", () => {
  assert.equal(avatarNameFromLegend("The Legend of River"), "River");
  assert.equal(avatarNameFromLegend("The Legend of A"), "Builder");
});

test("the guided path resumes at the next unfinished step", () => {
  assert.equal(firstPathStep({ agreed: false, legendName: null, characterName: null, avatar: false, firstPathDone: false }), "welcome");
  assert.equal(firstPathStep({ agreed: true, legendName: null, characterName: null, avatar: false, firstPathDone: false }), "legend");
  assert.equal(firstPathStep({ agreed: true, legendName: "The Legend of River", characterName: null, avatar: false, firstPathDone: false }), "adopt");
  assert.equal(firstPathStep({ agreed: true, legendName: "The Legend of River", characterName: "Lantern", avatar: false, firstPathDone: false }), "mission");
  assert.equal(firstPathStep({ agreed: true, legendName: "The Legend of River", characterName: "Lantern", avatar: true, firstPathDone: false }), "done");
  assert.equal(founderById("founder-lantern")?.name, "Lantern");
  assert.equal(founderById("missing"), null);
});
