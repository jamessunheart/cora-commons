import assert from "node:assert/strict";
import test from "node:test";
import {
  hostJoinCodeVisible,
  hostMemberNameVisible,
  mayConfirmFinalStep,
  mayReviewOwnMechanic,
  publicLegendName,
  publicMentorName,
  publicMemberLabel,
  publicTalkAuthor,
  viewerIsSignedOut,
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

test("signed-out views hide personal legend names and talk authors", () => {
  assert.equal(publicLegendName({ signedOut: true, name: "River", ai: false, example: false, guest: true, mine: false }), "A guest");
  assert.equal(publicLegendName({ signedOut: true, name: "River", ai: false, example: false, guest: false, mine: false }), "A Legend");
  assert.equal(publicLegendName({ signedOut: true, name: "Grok", ai: true, example: false, guest: false, mine: false }), "Grok");
  assert.equal(publicLegendName({ signedOut: false, name: "River", ai: false, example: false, guest: true, mine: true }), "River");
  assert.equal(publicLegendName({ signedOut: true, name: "River", ai: false, example: false, guest: false, mine: false, optedIn: true }), "River");
  assert.equal(viewerIsSignedOut(null), true);
  assert.equal(viewerIsSignedOut("guest:abc"), true);
  assert.equal(viewerIsSignedOut("user:abc"), false);
  assert.equal(publicMentorName({ signedOut: true, name: "River", kind: "human", example: false, mine: false, optedIn: false }), "Human mentor");
  assert.equal(publicMentorName({ signedOut: true, name: "River", kind: "human", example: false, mine: false, optedIn: true }), "River");
  assert.equal(publicMentorName({ signedOut: true, name: "ONE Mentor", kind: "ai", example: true, mine: false, optedIn: false }), "ONE Mentor");
  assert.equal(publicTalkAuthor(true, "River"), "A member");
  assert.equal(publicTalkAuthor(true, "River", true), "River");
  assert.equal(publicTalkAuthor(false, "River"), "River");
  assert.equal(publicMemberLabel({ signedOut: true, name: "River", example: false, mine: false, optedIn: false }), "A member");
  assert.equal(publicMemberLabel({ signedOut: true, name: "River", example: false, mine: false, optedIn: true }), "River");
});
