import assert from "node:assert/strict";
import { test } from "node:test";
import {
  characterStory,
  lapseView,
  mentorOperatorYield,
  mentorReward,
  nextLevel,
  oneMentorLoop,
  pathComplete,
  canSpawnDrone,
  DEFAULT_CONSENT,
  droneYield,
  heartbeatPlan,
  mayAct,
  missionInvite,
  optimizationScore,
  regionNeeds,
  resolveOperatorMode,
  trustScore,
  DRONE_DEPTH_LIMIT,
  stageForPoints,
  stubOutcome,
  sustainability,
  workYield,
  worldProgress,
  AI_CHARACTER_HOME,
  askLegendStub,
  cleanLegendName,
  decideLegendStub,
  legendPrincipleInvite,
  narrateLegendDescent,
  spreadLabel,
  storyArcFrom,
} from "./simulation.ts";

test("stages rise with illustrative points", () => {
  assert.equal(stageForPoints(0), "Moment");
  assert.equal(stageForPoints(30), "Story");
  assert.equal(stageForPoints(90), "Journey");
  assert.equal(stageForPoints(200), "Saga");
  assert.equal(stageForPoints(400), "Legacy");
});

test("explorer upkeep is paid in points and the rest goes to the World Fund", () => {
  const earned = workYield(60, "explorer", false);
  assert.equal(earned.pointsEarned, 15);
  assert.equal(earned.upkeepPaid, 2);
  assert.equal(earned.pointsNet, 13);
  assert.equal(earned.toOperator, 0);
  assert.equal(earned.toFund, 2);
  assert.equal(earned.coversUpkeep, true);
});

test("a steward operator receives half the upkeep", () => {
  const earned = workYield(60, "steward", true);
  assert.equal(earned.upkeepPaid, 6);
  assert.equal(earned.toOperator, 3);
  assert.equal(earned.toFund, 3);
});

test("an explorer cannot send upkeep to an operator", () => {
  const earned = workYield(60, "explorer", true);
  assert.equal(earned.toOperator, 0);
  assert.equal(earned.toFund, 2);
});

test("the world brightens when real contributions and visions arrive", () => {
  const quiet = worldProgress({ realPoints: 0, visionSupport: 0, realMembers: 0 });
  const alive = worldProgress({ realPoints: 200, visionSupport: 12, realMembers: 3 });
  assert.equal(quiet.usingExamples, true);
  assert.equal(alive.usingExamples, false);
  assert.ok(alive.spread > quiet.spread);
  assert.ok(alive.classicLift > quiet.classicLift);
});

test("the time-lapse starts small and the classic layer stays quieter", () => {
  const input = { realPoints: 40, visionSupport: 2, realMembers: 1 };
  const start = lapseView(input, 0.08, "enhanced");
  const full = lapseView(input, 1, "enhanced");
  const classic = lapseView(input, 1, "classic");
  assert.ok(start.spread < full.spread);
  assert.ok(classic.classicLift < full.classicLift);
});

test("sustainability includes labeled example members", () => {
  const meter = sustainability([{ levelId: "explorer", playForMe: true }]);
  assert.equal(meter.includesExamples, true);
  assert.equal(meter.sustainable, true);
  assert.ok(meter.earnPerMinute > meter.upkeepPerMinute);
});

test("the AI panel stub never claims a real model call", () => {
  const result = stubOutcome("Help a neighbor rest", "Helping others");
  assert.equal(result.stub, true);
  assert.match(result.outcome, /No real AI was called/);
  assert.equal(result.points, 3);
});

test("a mentee levels up only when the path is checked", () => {
  assert.equal(nextLevel("explorer"), "builder");
  assert.equal(nextLevel("steward"), null);
  assert.equal(pathComplete("explorer", ["charter", "mentor-assigned", "character", "avatar", "goal"]), false);
  assert.equal(
    pathComplete("explorer", ["charter", "mentor-assigned", "character", "avatar", "goal", "mentor-meet"]),
    true,
  );
});

test("mentor rewards split between the mentor and the World Fund", () => {
  assert.deepEqual(mentorReward("builder"), { points: 12, toMentor: 6, toFund: 6 });
  assert.deepEqual(mentorReward("steward"), { points: 24, toMentor: 12, toFund: 12 });
  assert.deepEqual(mentorReward("explorer"), { points: 0, toMentor: 0, toFund: 0 });
});

test("an AI mentor operator funds the mentor and sends surplus to the World Fund", () => {
  const yielded = mentorOperatorYield(60);
  assert.equal(yielded.creditsEarned, 8);
  assert.equal(yielded.upkeepPaid, 5);
  assert.equal(yielded.surplus, 3);
  assert.equal(yielded.selfSustaining, true);
  const loop = oneMentorLoop(yielded);
  assert.equal(loop.freeToMembers, true);
  assert.equal(loop.selfFunding, true);
  assert.equal(loop.paysMentor, 5);
  assert.equal(loop.surplusToFund, 3);
});

test("autonomous operator mode unlocks only above the trust threshold", () => {
  const high = trustScore({ honestContributions: 10, charterCompliance: 90, feedback: 80 });
  const low = trustScore({ honestContributions: 1, charterCompliance: 40, feedback: 20 });
  assert.ok(high >= 70);
  assert.ok(low < 40);
  assert.equal(resolveOperatorMode(high, "autonomous"), "autonomous");
  assert.equal(resolveOperatorMode(55, "autonomous"), "assisted");
  assert.equal(resolveOperatorMode(low, "autonomous"), "human");
  assert.equal(resolveOperatorMode(high, "human"), "human");
});

test("a drone stays inside its parent's trust and the depth limit", () => {
  assert.equal(DRONE_DEPTH_LIMIT, 3);
  assert.equal(canSpawnDrone({ depth: 1, trust: 80, mode: "assisted" }, 70), true);
  assert.equal(canSpawnDrone({ depth: 1, trust: 80, mode: "assisted" }, 90), false);
  assert.equal(canSpawnDrone({ depth: 3, trust: 80, mode: "autonomous" }, 40), false);
  assert.equal(canSpawnDrone({ depth: 1, trust: 80, mode: "human" }, 40), false);
  const yielded = droneYield(2);
  assert.ok(yielded.creditsEarned >= yielded.upkeepPaid);
  assert.equal(yielded.surplus, yielded.creditsEarned - yielded.upkeepPaid);
});

test("missions stay invitations and optimization rises as needs ease", () => {
  const needs = regionNeeds(
    [{ id: "koh-phangan", name: "Koh Phangan, Thailand" }, { id: "cairo", name: "Cairo, Egypt" }],
    { "koh-phangan": 90, cairo: 10 },
  );
  assert.equal(needs[0]?.regionId, "cairo");
  const invite = missionInvite(needs[0]!, "planet");
  assert.equal(invite.invitation, true);
  const before = optimizationScore(needs, 0, 2);
  const after = optimizationScore(regionNeeds(
    [{ id: "koh-phangan", name: "Koh Phangan, Thailand" }, { id: "cairo", name: "Cairo, Egypt" }],
    { "koh-phangan": 90, cairo: 80 },
  ), 2, 0);
  assert.ok(after > before);
});

test("the heartbeat waits for pause, trust, and consent", () => {
  assert.equal(heartbeatPlan({ paused: true, trustedAutonomous: true, consented: true, openMissions: 4 }).act, false);
  assert.equal(heartbeatPlan({ paused: false, trustedAutonomous: false, consented: true, openMissions: 4 }).reason, "untrusted");
  assert.equal(heartbeatPlan({ paused: false, trustedAutonomous: true, consented: false, openMissions: 4 }).reason, "no-consent");
  assert.equal(heartbeatPlan({ paused: false, trustedAutonomous: true, consented: true, openMissions: 9 }).cap, 3);
  assert.equal(mayAct(DEFAULT_CONSENT, "autonomous"), false);
  assert.equal(mayAct(DEFAULT_CONSENT, "missions"), true);
});

test("a personal Legend name is stored as The Legend of the member", () => {
  assert.equal(cleanLegendName("River"), "The Legend of River");
  assert.equal(cleanLegendName("The Legend of River"), "The Legend of River");
  assert.equal(cleanLegendName("x"), null);
});

test("Legend invitations stay invitations and narration uses Legend names", () => {
  const invite = legendPrincipleInvite({
    legendName: "Legend of Rumi",
    principle: "Listen deeply",
    regionName: "Konya",
    reason: "Your principles match.",
  });
  assert.equal(invite.invitation, true);
  assert.match(invite.goal, /Apply this principle here/);
  assert.equal(
    narrateLegendDescent("Legend of Rumi", "Konya", "a poetry circle"),
    "The Legend of Rumi descended to Konya to host a poetry circle.",
  );
  assert.equal(spreadLabel("Legend of Tesla", 3, "Nairobi"), "The Legend of Tesla brought 3 new builders to Nairobi.");
});

test("Ask the Legend cites a record or says it does not know", () => {
  const unknown = askLegendStub({
    authorName: "James",
    active: false,
    principles: ["Placeholder — James will write this himself."],
    sayings: [],
    decisions: [],
    situation: "How should I begin?",
  });
  assert.equal(unknown.known, false);
  assert.match(unknown.label, /Legend's interpretation based on James's recorded principles/);
  const known = askLegendStub({
    authorName: "Hypatia",
    active: true,
    principles: ["Open learning"],
    sayings: [],
    decisions: [],
    situation: "A classroom needs open learning",
  });
  assert.equal(known.known, true);
  assert.match(known.cited, /Open learning/);
  const outside = askLegendStub({
    authorName: "Hypatia",
    active: true,
    principles: ["Open learning"],
    sayings: [],
    decisions: [],
    situation: "zzzz unrelated case",
  });
  assert.equal(outside.known, false);
});

test("a Legend decides only for those who invite it", () => {
  const blocked = decideLegendStub({
    authorName: "Hypatia",
    optedIn: false,
    scope: "this project",
    question: "Which lesson first?",
    principles: ["Open learning"],
  });
  assert.equal(blocked.allowed, false);
  const allowed = decideLegendStub({
    authorName: "Hypatia",
    optedIn: true,
    scope: "this project",
    question: "Which lesson first?",
    principles: ["Open learning"],
  });
  assert.equal(allowed.allowed, true);
  assert.match(allowed.decision, /No real AI was called/);
});

test("the story arc ends toward an optional Legacy Legend", () => {
  const arc = storyArcFrom({
    legendName: "The Legend of River",
    history: [{ kind: "legend", summary: "The Legend of River is yours.", createdAt: "2026-01-01" }],
    decisions: [],
    covenantStatus: null,
  });
  assert.equal(arc[0]?.title, "The Legend of River");
  assert.match(arc.at(-1)?.events[0]?.summary ?? "", /optional/);
});

test("an AI character story names its home as a label", () => {
  const story = characterStory({
    name: "River",
    role: "Helping others",
    levelId: "explorer",
    points: 12,
  });
  assert.match(story, new RegExp(AI_CHARACTER_HOME));
  assert.match(story, /River/);
});
