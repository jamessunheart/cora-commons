import assert from "node:assert/strict";
import test from "node:test";
import {
  actorMayReadFull,
  actorMayWrite,
  bindRowToActor,
  clientSpoofsActor,
  storedActorRole,
  type SharedRecordActor,
} from "./sharedRecordActor.ts";

const builder: SharedRecordActor = {
  signedIn: true,
  ownerKey: "user:builder",
  builderId: "user:builder",
  displayName: "Nia",
  role: "builder",
  membershipLevel: "builder",
  hasFullReadGrant: false,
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
