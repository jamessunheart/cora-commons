import assert from "node:assert/strict";
import test from "node:test";
import { claimAttemptAllowed, claimTokenAllowed, hashSecret, platformOwnerKey, secretsMatch } from "./ownerClaimRules.ts";

test("a claim token is high entropy and checked by hash", () => {
  const token = "a".repeat(43);
  assert.equal(claimTokenAllowed(token), true);
  assert.equal(claimTokenAllowed("short"), false);
  assert.equal(secretsMatch(token, hashSecret(token)), true);
  assert.equal(secretsMatch("b".repeat(43), hashSecret(token)), false);
});

test("claim attempts stop after the hourly limit", () => {
  assert.equal(claimAttemptAllowed(0), true);
  assert.equal(claimAttemptAllowed(8), false);
});

test("the public host does not expose an owner identity to bind automatically", () => {
  assert.equal(platformOwnerKey(), null);
});
