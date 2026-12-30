import assert from "node:assert/strict";
import test from "node:test";
import {
  guestActionAllowed,
  guestIssueAllowed,
  guestNetworkAllowed,
  guestKey,
  isGuestKey,
  publicTextAllowed,
  readCookie,
} from "./guestRules.ts";

test("a guest key stays distinct from a signed-in account", () => {
  assert.equal(isGuestKey(guestKey("abc")), true);
  assert.equal(isGuestKey("user:dev"), false);
});

test("public names reject links and a basic profanity list", () => {
  assert.equal(publicTextAllowed("River"), true);
  assert.equal(publicTextAllowed("see https://example.com"), false);
  assert.equal(publicTextAllowed("www.example.com"), false);
  assert.equal(publicTextAllowed("shit"), false);
});

test("guest issue and action caps stay at the published limits", () => {
  assert.equal(guestIssueAllowed(39), true);
  assert.equal(guestIssueAllowed(40), false);
  assert.equal(guestActionAllowed(19), true);
  assert.equal(guestActionAllowed(20), false);
  assert.equal(guestNetworkAllowed(239), true);
  assert.equal(guestNetworkAllowed(240), false);
});

test("the guest cookie can be read from a request header", () => {
  assert.equal(readCookie("a=1; ow_guest=id.sig; b=2", "ow_guest"), "id.sig");
  assert.equal(readCookie(null, "ow_guest"), null);
});
