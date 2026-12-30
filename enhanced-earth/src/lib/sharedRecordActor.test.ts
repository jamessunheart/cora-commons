import assert from "node:assert/strict";
import test from "node:test";
import {
  actorMayReadFull,
  actorMayWrite,
  aiBuilderFromName,
  bindRowToActor,
  clientSpoofsActor,
  roleOf,
  storedActorRole,
  type SharedRecordActor,
} from "./sharedRecordActor.ts";
import {
  mayAwardSharedRecordCredit,
} from "./sharedRecordRules.ts";

const builder: SharedRecordActor = {
  signedIn: true,
  ownerKey: "user:builder",
  builderId: "user:builder",
  displayName: "Nia",
  role: "builder",
  membershipLevel: "builder",
  hasFullReadGrant: false,
  kind: "human",
};

test("full reads stay with the owner, a steward, or a full-read grant", () => {
  assert.equal(actorMayReadFull({ ...builder, signedIn: false, role: null }), false);
  assert.equal(actorMayReadFull(builder), false);
  assert.equal(actorMayReadFull({ ...builder, role: "full_read", hasFullReadGrant: true }), true);
  assert.equal(actorMayReadFull({ ...builder, role: "steward", membershipLevel: "steward" }), true);
  assert.equal(actorMayReadFull({ ...builder, role: "owner" }), true);
});

test("a spoofed name, id, or role in the body is rejected", () => {
  assert.equal(clientSpoofsActor({ Piece: "Gate" }, builder), false);
  assert.equal(clientSpoofsActor({ name: "Nia", "Builder ID": "user:builder", Role: "builder" }, builder), false);
  assert.equal(clientSpoofsActor({ name: "Lumen" }, builder), true);
  assert.equal(clientSpoofsActor({ "Builder ID": "user:owner" }, builder), true);
  assert.equal(clientSpoofsActor({ Role: "owner" }, builder), true);
  const bound = bindRowToActor({ name: "Lumen", Role: "owner", Piece: "Gate" }, builder);
  assert.equal(bound.name, "Nia");
  assert.equal(bound.builderId, "user:builder");
  assert.equal(bound.Role, "builder");
  assert.equal(storedActorRole({ ...builder, role: "full_read" }), "builder");
  assert.equal(actorMayWrite(builder), true);
  assert.equal(actorMayWrite({ ...builder, displayName: null }), false);
});

test("full_read is read-only and is not given to a non-builder", () => {
  assert.equal(roleOf({ isOwner: false, membershipLevel: "explorer", hasFullReadGrant: true }), null);
  assert.equal(roleOf({ isOwner: false, membershipLevel: "builder", hasFullReadGrant: true }), "full_read");
  const reader = { ...builder, role: "full_read" as const, membershipLevel: "builder", hasFullReadGrant: true };
  assert.equal(actorMayReadFull(reader), true);
  assert.equal(actorMayWrite(reader), true);
  assert.equal(actorMayWrite({ ...reader, membershipLevel: "explorer", role: "full_read" }), false);
  assert.equal(actorMayWrite({ ...reader, membershipLevel: "explorer", role: null }), false);
  assert.equal(actorMayReadFull({ ...reader, membershipLevel: "explorer", role: null }), false);
});

test("a human session cannot write as Claude, Astra or Grok", () => {
  assert.equal(aiBuilderFromName("Claude")?.id, "ai:claude");
  assert.equal(actorMayWrite({ ...builder, displayName: "Claude" }), false);
  assert.equal(actorMayWrite({ ...builder, displayName: "Astra" }), false);
  assert.equal(actorMayWrite({ ...builder, displayName: "Grok" }), false);
  for (const displayName of ["The Legend of Grok, the Wayfinder", "ChatGPT (Astra)", "ChatGPT", "Cla\u200bude", "\uff23laude"]) {
    assert.equal(actorMayWrite({ ...builder, displayName }), false, displayName);
  }
  for (const displayName of ["Claudette", "Claude Monet"]) assert.equal(actorMayWrite({ ...builder, displayName }), true, displayName);
  assert.equal(clientSpoofsActor({ By: "Claude", name: "Claude" }, builder), true);
  const claude = {
    ...builder,
    ownerKey: "ai:tok_claude",
    builderId: "ai:claude",
    displayName: "Claude",
    kind: "ai" as const,
  };
  assert.equal(actorMayWrite(claude), true);
  assert.equal(clientSpoofsActor({ By: "Astra", name: "Astra" }, claude), true);
  assert.equal(bindRowToActor({ By: "Astra", name: "Astra", Piece: "Gate" }, claude).name, "Claude");
});

test("Recorded by and Verdict stay separate from the signed-in actor", () => {
  const bound = bindRowToActor({ "Recorded by": "Steward", Verdict: "pass", Piece: "Gate" }, builder);
  assert.equal(bound.name, "Nia");
  assert.equal(bound["Recorded by"], "Steward");
  assert.equal(bound.Verdict, "pass");
  assert.equal(mayAwardSharedRecordCredit({ independentReviewerVerified: false, reviewerId: "user:builder", makerId: "lumen" }), false);
  assert.equal(mayAwardSharedRecordCredit({ independentReviewerVerified: true, reviewerId: "user:builder", makerId: "user:builder" }), false);
  assert.equal(mayAwardSharedRecordCredit({ independentReviewerVerified: true, reviewerId: "user:steward", makerId: "user:builder" }), true);
});
