import assert from "node:assert/strict";
import test from "node:test";
import {
  accountSub,
  configuredOwnerSub,
  controlRateDecision,
  mayChangeWorldControls,
} from "./worldControlRules.ts";

test("only the app owner and stewards may change shared world controls", () => {
  assert.equal(mayChangeWorldControls({
    kind: "person",
    sub: "user:dev",
    membershipLevel: "explorer",
    ownerSub: "user:dev",
  }), true);
  assert.equal(mayChangeWorldControls({
    kind: "person",
    sub: "user:member",
    membershipLevel: "steward",
    ownerSub: "user:dev",
  }), true);
  assert.equal(mayChangeWorldControls({
    kind: "person",
    sub: "user:member",
    membershipLevel: "builder",
    ownerSub: "user:dev",
  }), false);
  assert.equal(mayChangeWorldControls({
    kind: "key",
    sub: "user:dev",
    membershipLevel: "steward",
    ownerSub: "user:dev",
  }), false);
});

test("shared control changes wait a minute and stop at the daily cap", () => {
  assert.deepEqual(controlRateDecision({ now: 10_000, lastAt: null, changesToday: 0 }), { allowed: true, reason: "ok" });
  assert.deepEqual(controlRateDecision({ now: 20_000, lastAt: 10_000, changesToday: 1 }), { allowed: false, reason: "minute" });
  assert.deepEqual(controlRateDecision({ now: 80_000, lastAt: 10_000, changesToday: 1 }), { allowed: true, reason: "ok" });
  assert.deepEqual(controlRateDecision({ now: 80_000, lastAt: 10_000, changesToday: 8 }), { allowed: false, reason: "day" });
});

test("local play treats the simulated viewer as the app owner", () => {
  assert.equal(configuredOwnerSub({}), "user:dev");
  assert.equal(configuredOwnerSub({ CURSOR_APP_ID: "app", APP_OWNER_SUB: "user:owner" }), "");
  assert.equal(accountSub("preview:user:dev"), "user:dev");
});

test("a claimed guest owner may change world controls", () => {
  assert.equal(mayChangeWorldControls({
    kind: "guest",
    sub: "guest:abc",
    membershipLevel: "explorer",
    ownerSub: "guest:abc",
  }), true);
  assert.equal(mayChangeWorldControls({
    kind: "guest",
    sub: "guest:other",
    membershipLevel: "steward",
    ownerSub: "guest:abc",
  }), false);
});
