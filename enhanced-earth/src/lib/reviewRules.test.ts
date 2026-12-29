import assert from "node:assert/strict";
import test from "node:test";
import {
  hostJoinCodeVisible,
  hostMemberNameVisible,
  mayConfirmFinalStep,
  mayReviewOwnMechanic,
  selfConfirmAllowed,
  tokenIssueAllowed,
} from "./reviewRules.ts";

test("a new account cannot confirm the step that grants Steward", () => {
  assert.equal(selfConfirmAllowed("explorer", "mentor-meet"), true);
  assert.equal(selfConfirmAllowed("builder", "mentor-review"), false);
  assert.equal(
    mayConfirmFinalStep({
      actorIsOwner: false,
      actorLevel: "builder",
      actorKey: "guest:a",
      memberKey: "guest:a",
    }),
    false,
  );
  assert.equal(
    mayConfirmFinalStep({
      actorIsOwner: false,
      actorLevel: "steward",
      actorKey: "user:steward",
      memberKey: "guest:a",
    }),
    true,
  );
});

test("a proposer cannot approve their own mechanic", () => {
  assert.equal(mayReviewOwnMechanic("guest:a", "guest:a"), false);
  assert.equal(mayReviewOwnMechanic("guest:a", "user:steward"), true);
});

test("signed-out host views hide join codes and member names", () => {
  assert.equal(hostJoinCodeVisible({ signedIn: false, hostSteward: true }), false);
  assert.equal(hostMemberNameVisible({ signedOut: true, optedIn: true, mine: false }), false);
  assert.equal(hostMemberNameVisible({ signedOut: false, optedIn: false, mine: false }), false);
  assert.equal(hostMemberNameVisible({ signedOut: false, optedIn: true, mine: false }), true);
});

test("one member cannot hold more than the AI token cap", () => {
  assert.equal(tokenIssueAllowed(2), true);
  assert.equal(tokenIssueAllowed(3), false);
});
