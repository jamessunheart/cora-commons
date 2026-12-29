import assert from "node:assert/strict";
import test from "node:test";
import { claimAttemptAllowed, claimLink, claimOrigin, claimRetrievalAllowed, claimStillOpen, claimTokenAllowed, hashSecret, platformOwnerKey, secretsMatch } from "./ownerClaimRules.ts";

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

test("a claim stays open only before an owner exists and before it expires", () => {
  const later = new Date(Date.now() + 60_000).toISOString();
  const earlier = new Date(Date.now() - 60_000).toISOString();
  assert.equal(claimStillOpen({ ownerKey: null, expiresAt: later }), true);
  assert.equal(claimStillOpen({ ownerKey: "guest:owner", expiresAt: later }), false);
  assert.equal(claimStillOpen({ ownerKey: null, expiresAt: earlier }), false);
  assert.equal(claimStillOpen({ ownerKey: null, expiresAt: null }), false);
});

test("the claim link keeps the token out of the query string", () => {
  assert.equal(claimLink("https://example.test", "abc"), "https://example.test/#claim=abc");
  assert.equal(claimRetrievalAllowed(7), true);
  assert.equal(claimRetrievalAllowed(8), false);
});

test("a published claim link uses the public app address", () => {
  assert.equal(claimOrigin("https://internal.example/api/owner-claim-admin", true), "https://enhanced-earth.apps.grok.bot");
  assert.equal(claimOrigin("http://127.0.0.1:43123/api/owner-claim-admin", false), "http://127.0.0.1:43123");
});
