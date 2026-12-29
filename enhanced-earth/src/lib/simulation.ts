import { EXAMPLE_AVATARS, type Stage } from "./game.ts";

/** Illustrative contribution points earned each second while play-for-me is on. */
export const POINTS_PER_SECOND = 1 / 4;

/** A returning visit can catch up at most this many seconds of work. */
export const CATCH_UP_CAP_SECONDS = 8 * 60 * 60;

export const ONE_MENTOR_ID = "one-mentor";
export const ONE_MENTOR_HOME = "FullPotential.com";
export const AI_CHARACTER_HOME = "FullPotential.AI";

/** Illustrative credits an AI mentor's operator earns each minute. */
export const MENTOR_OPERATOR_CREDITS_PER_MINUTE = 8;
/** Illustrative credits that cover an AI mentor's own running cost each minute. */
export const MENTOR_UPKEEP_CREDITS_PER_MINUTE = 5;

export const LEVELS = [
  {
    id: "explorer",
    label: "Explorer",
    blurb: "I run my avatar myself.",
    upkeepPerMinute: 2,
  },
  {
    id: "builder",
    label: "Builder",
    blurb: "More tools: visions, and a wider hand in the world.",
    upkeepPerMinute: 4,
  },
  {
    id: "steward",
    label: "Steward",
    blurb: "The highest level. An operator may run the avatar.",
    upkeepPerMinute: 6,
  },
] as const;

export type LevelId = (typeof LEVELS)[number]["id"];

export const LEVEL_ORDER: LevelId[] = ["explorer", "builder", "steward"];

export const STAGE_THRESHOLDS: { stage: Stage; minPoints: number }[] = [
  { stage: "Moment", minPoints: 0 },
  { stage: "Story", minPoints: 30 },
  { stage: "Journey", minPoints: 90 },
  { stage: "Saga", minPoints: 200 },
  { stage: "Legacy", minPoints: 400 },
];

export const PILLARS = [
  { id: "intelligence", label: "Collective intelligence" },
  { id: "flourishing", label: "Human flourishing" },
  { id: "planet", label: "Planetary well-being" },
] as const;

export type PillarId = (typeof PILLARS)[number]["id"];

export type Milestone = {
  id: string;
  levelId: LevelId;
  label: string;
  mentorConfirms: boolean;
};

export const MILESTONES: Milestone[] = [
  { id: "charter", levelId: "explorer", label: "Agreed to the charter", mentorConfirms: false },
  { id: "mentor-assigned", levelId: "explorer", label: "Received the ONE Mentor", mentorConfirms: false },
  { id: "character", levelId: "explorer", label: "Created your ONE AI Character", mentorConfirms: false },
  { id: "avatar", levelId: "explorer", label: "Placed the avatar on the globe", mentorConfirms: false },
  { id: "goal", levelId: "explorer", label: "Gave the avatar a first goal", mentorConfirms: false },
  { id: "mentor-meet", levelId: "explorer", label: "Walked the first step with the mentor", mentorConfirms: true },
  { id: "vision", levelId: "builder", label: "Proposed or supported a vision", mentorConfirms: false },
  { id: "upkeep", levelId: "builder", label: "Paid upkeep while the avatar worked", mentorConfirms: false },
  { id: "contribution", levelId: "builder", label: "Logged a contribution", mentorConfirms: false },
  { id: "mentor-review", levelId: "builder", label: "Reviewed the path with the mentor", mentorConfirms: true },
  { id: "operator", levelId: "steward", label: "Chose how the avatar is run", mentorConfirms: false },
  { id: "fund", levelId: "steward", label: "Sent upkeep to the World Fund", mentorConfirms: false },
  { id: "guide", levelId: "steward", label: "Stood ready to guide another member", mentorConfirms: false },
  { id: "mentor-care", levelId: "steward", label: "Kept the charter in the work, with the mentor", mentorConfirms: true },
];

export function isLevelId(value: string): value is LevelId {
  return LEVELS.some((level) => level.id === value);
}

export function isPillarId(value: string): value is PillarId {
  return PILLARS.some((pillar) => pillar.id === value);
}

export function levelById(id: string) {
  return LEVELS.find((level) => level.id === id) ?? LEVELS[0];
}

export function nextLevel(levelId: string): LevelId | null {
  const index = LEVEL_ORDER.indexOf(isLevelId(levelId) ? levelId : "explorer");
  return LEVEL_ORDER[index + 1] ?? null;
}

export function stageForPoints(points: number): Stage {
  let current: Stage = "Moment";
  for (const row of STAGE_THRESHOLDS) {
    if (points >= row.minPoints) current = row.stage;
  }
  return current;
}

export function milestonesFor(levelId: string): Milestone[] {
  const level = isLevelId(levelId) ? levelId : "explorer";
  return MILESTONES.filter((item) => item.levelId === level);
}

export function pathComplete(levelId: string, checked: readonly string[]): boolean {
  return milestonesFor(levelId).every((item) => checked.includes(item.id));
}

export type WorkYield = {
  seconds: number;
  pointsEarned: number;
  upkeepDue: number;
  upkeepPaid: number;
  pointsNet: number;
  toOperator: number;
  toFund: number;
  crossoverPerMinute: number;
  coversUpkeep: boolean;
};

/** Points earned, upkeep paid, and the split between an operator and the World Fund. */
export function workYield(seconds: number, levelId: string, operatorOn: boolean): WorkYield {
  const level = levelById(levelId);
  const capped = Math.min(Math.max(0, seconds), CATCH_UP_CAP_SECONDS);
  const pointsEarned = Math.floor(capped * POINTS_PER_SECOND);
  const upkeepDue = Math.floor((capped / 60) * level.upkeepPerMinute);
  const upkeepPaid = Math.min(pointsEarned, upkeepDue);
  const stewardOperator = operatorOn && level.id === "steward";
  const toOperator = stewardOperator ? Math.floor(upkeepPaid / 2) : 0;
  const earnPerMinute = POINTS_PER_SECOND * 60;
  return {
    seconds: capped,
    pointsEarned,
    upkeepDue,
    upkeepPaid,
    pointsNet: pointsEarned - upkeepPaid,
    toOperator,
    toFund: upkeepPaid - toOperator,
    crossoverPerMinute: level.upkeepPerMinute,
    coversUpkeep: earnPerMinute >= level.upkeepPerMinute,
  };
}

export type MentorReward = {
  points: number;
  toMentor: number;
  toFund: number;
};

/** When a mentee levels up, the mentor earns points. Half stays with the mentor for upkeep; half goes to the World Fund. */
export function mentorReward(reached: LevelId): MentorReward {
  const points = reached === "builder" ? 12 : reached === "steward" ? 24 : 0;
  const toMentor = Math.floor(points / 2);
  return { points, toMentor, toFund: points - toMentor };
}

export type MentorOperatorYield = {
  seconds: number;
  creditsEarned: number;
  upkeepDue: number;
  upkeepPaid: number;
  surplus: number;
  selfSustaining: boolean;
};

/** An AI mentor's operator earns credits, those credits pay the mentor's running cost, and any surplus goes to the World Fund. */
export function mentorOperatorYield(seconds: number): MentorOperatorYield {
  const capped = Math.min(Math.max(0, seconds), CATCH_UP_CAP_SECONDS);
  const creditsEarned = Math.floor((capped / 60) * MENTOR_OPERATOR_CREDITS_PER_MINUTE);
  const upkeepDue = Math.floor((capped / 60) * MENTOR_UPKEEP_CREDITS_PER_MINUTE);
  const upkeepPaid = Math.min(creditsEarned, upkeepDue);
  return {
    seconds: capped,
    creditsEarned,
    upkeepDue,
    upkeepPaid,
    surplus: creditsEarned - upkeepPaid,
    selfSustaining: creditsEarned >= upkeepDue && MENTOR_OPERATOR_CREDITS_PER_MINUTE >= MENTOR_UPKEEP_CREDITS_PER_MINUTE,
  };
}

export function mentorBonusCredits(kind: "level-up" | "contribution" | "guidance"): number {
  if (kind === "level-up") return 6;
  if (kind === "contribution") return 2;
  return 1;
}

export const OPERATOR_MODES = ["human", "assisted", "autonomous"] as const;
export type OperatorMode = (typeof OPERATOR_MODES)[number];

export const TRUST_ASSISTED = 40;
export const TRUST_AUTONOMOUS = 70;

export function isOperatorMode(value: string): value is OperatorMode {
  return OPERATOR_MODES.some((mode) => mode === value);
}

/** Trust is illustrative and comes from honest contributions, charter compliance, and member feedback. */
export function trustScore(input: {
  honestContributions: number;
  charterCompliance: number;
  feedback: number;
}): number {
  const honest = Math.min(100, Math.max(0, input.honestContributions) * 8);
  const charter = Math.min(100, Math.max(0, input.charterCompliance));
  const feedback = Math.min(100, Math.max(0, input.feedback));
  return Math.round(honest * 0.4 + charter * 0.35 + feedback * 0.25);
}

export function allowedOperatorModes(trust: number): OperatorMode[] {
  if (trust >= TRUST_AUTONOMOUS) return ["human", "assisted", "autonomous"];
  if (trust >= TRUST_ASSISTED) return ["human", "assisted"];
  return ["human"];
}

/** A human can always take over. Autonomous mode holds only while trust stays above the threshold. */
export function resolveOperatorMode(trust: number, requested: string): OperatorMode {
  const wanted = isOperatorMode(requested) ? requested : "human";
  const allowed = allowedOperatorModes(trust);
  if (allowed.includes(wanted)) return wanted;
  if (wanted === "autonomous" && allowed.includes("assisted")) return "assisted";
  return "human";
}

export const DRONE_DEPTH_LIMIT = 3;

export function canSpawnDrone(parent: { depth: number; trust: number; mode: string }, childTrust: number): boolean {
  if (parent.depth >= DRONE_DEPTH_LIMIT) return false;
  if (parent.mode === "human") return false;
  if (parent.trust < TRUST_ASSISTED) return false;
  if (childTrust > parent.trust) return false;
  return childTrust >= 0;
}

export function droneYield(depth: number) {
  const creditsEarned = Math.max(1, 4 - depth);
  const upkeepPaid = 1;
  return {
    creditsEarned,
    upkeepPaid,
    surplus: Math.max(0, creditsEarned - upkeepPaid),
  };
}

export function oneMentorLoop(yielded: MentorOperatorYield) {
  return {
    operatorEarns: yielded.creditsEarned,
    paysMentor: yielded.upkeepPaid,
    surplusToFund: yielded.surplus,
    selfFunding: yielded.selfSustaining,
    freeToMembers: true,
  };
}

export type WorldInputs = {
  realPoints: number;
  visionSupport: number;
  realMembers: number;
};

export function worldProgress(input: WorldInputs) {
  const examplePoints = EXAMPLE_AVATARS.reduce((sum, avatar) => sum + avatar.points, 0);
  const usingExamples = input.realMembers === 0;
  const spread = Math.min(
    1,
    0.18 + examplePoints / 22000 + input.realPoints / 400 + input.visionSupport / 30,
  );
  const classicLift = Math.min(1, spread * 0.62 + input.realPoints / 500 + input.visionSupport / 40);
  return { spread, classicLift, examplePoints, usingExamples };
}

export function lapseView(input: WorldInputs, lapse: number, layer: "classic" | "enhanced" | "etheric") {
  const progress = worldProgress(input);
  const shown = Math.min(1, Math.max(0, lapse));
  return {
    spread: progress.spread * shown,
    classicLift: layer === "classic" ? progress.classicLift * shown * 0.45 : progress.classicLift * shown,
    usingExamples: progress.usingExamples,
  };
}

export function sustainability(playing: { levelId: string; playForMe: boolean }[]) {
  const exampleUpkeep = EXAMPLE_AVATARS.length * LEVELS[0].upkeepPerMinute;
  const exampleEarn = EXAMPLE_AVATARS.length * POINTS_PER_SECOND * 60;
  let earn = exampleEarn;
  let upkeep = exampleUpkeep;
  for (const member of playing) {
    upkeep += levelById(member.levelId).upkeepPerMinute;
    if (member.playForMe) earn += POINTS_PER_SECOND * 60;
  }
  const ratio = upkeep === 0 ? 1 : earn / upkeep;
  return {
    earnPerMinute: Math.round(earn),
    upkeepPerMinute: Math.round(upkeep),
    ratio,
    sustainable: ratio >= 1,
    includesExamples: true,
  };
}

export function stubOutcome(goal: string, contributionLabel: string) {
  const trimmed = goal.trim().replace(/\s+/g, " ").slice(0, 180);
  return {
    goal: trimmed,
    outcome: `Stub outcome: the avatar treated “${trimmed}” as a request to help with ${contributionLabel.toLowerCase()}. It logged an example contribution. No real AI was called.`,
    points: 3,
    stub: true as const,
  };
}

export function characterLevel(levelId: string, points: number): string {
  const level = levelById(levelId).label;
  return `${level} · ${stageForPoints(points)}`;
}

export function characterStory(input: {
  name: string;
  role: string;
  levelId: string;
  points: number;
  example?: boolean;
}): string {
  const stage = stageForPoints(input.points);
  const level = levelById(input.levelId).label;
  const prefix = input.example ? "Example character. " : "";
  return `${prefix}${input.name} is a ${level} whose work is ${input.role.toLowerCase()}. The story is at the ${stage} stage, grown from contributions. Home: ${AI_CHARACTER_HOME}.`;
}

export function cleanVisionTitle(value: string): string | null {
  const title = value.trim().replace(/\s+/g, " ");
  if (title.length < 4 || title.length > 80) return null;
  if (/[<>]/.test(title)) return null;
  return title;
}

export function cleanGoal(value: string): string | null {
  const goal = value.trim().replace(/\s+/g, " ");
  if (goal.length < 3 || goal.length > 180) return null;
  return goal;
}

export const HEARTBEAT_MS = 60 * 60 * 1000;
export const HEARTBEAT_CHANGE_CAP = 3;

export type ConsentScope = {
  mentorGuide: boolean;
  operatorAct: boolean;
  droneObserve: boolean;
  autonomous: boolean;
  missions: boolean;
};

export const DEFAULT_CONSENT: ConsentScope = {
  mentorGuide: true,
  operatorAct: false,
  droneObserve: true,
  autonomous: false,
  missions: true,
};

export function mayAct(scope: ConsentScope, action: keyof ConsentScope): boolean {
  return scope[action] === true;
}

export type NeedRegion = {
  regionId: string;
  name: string;
  glow: number;
  need: number;
};

export function regionNeeds(
  regions: { id: string; name: string }[],
  glowByRegion: Record<string, number>,
): NeedRegion[] {
  return regions
    .map((region) => {
      const glow = glowByRegion[region.id] ?? 0;
      return { regionId: region.id, name: region.name, glow, need: Math.max(0, 1 - glow / 120) };
    })
    .sort((a, b) => b.need - a.need);
}

export function optimizationScore(needs: NeedRegion[], missionsDone: number, missionsOpen: number): number {
  if (needs.length === 0) return 0;
  const coverage = needs.reduce((sum, region) => sum + (1 - region.need), 0) / needs.length;
  const missionPart = missionsDone + missionsOpen === 0 ? 0 : missionsDone / (missionsDone + missionsOpen);
  return Math.round(Math.min(100, coverage * 70 + missionPart * 30));
}

export function missionInvite(need: NeedRegion, pillar: PillarId) {
  return {
    goal: `Bring light back to ${need.name}`,
    regionId: need.regionId,
    pillar,
    creditReward: 4 + Math.round(need.need * 6),
    invitation: true as const,
  };
}

export function narrateMission(regionName: string, characterName: string, pillarLabel: string) {
  return `In ${regionName}, ${characterName}'s drone marked a ${pillarLabel.toLowerCase()} mission, and the region glows a little brighter.`;
}

export function newsHeadline(regionName: string, score: number) {
  return `${regionName} rises as Enhanced Earth reaches optimization ${score}.`;
}

export function heartbeatPlan(input: {
  paused: boolean;
  trustedAutonomous: boolean;
  consented: boolean;
  openMissions: number;
}) {
  if (input.paused) return { act: false, reason: "paused" as const, cap: 0 };
  if (!input.trustedAutonomous) return { act: false, reason: "untrusted" as const, cap: 0 };
  if (!input.consented) return { act: false, reason: "no-consent" as const, cap: 0 };
  return { act: true, reason: "ready" as const, cap: Math.min(HEARTBEAT_CHANGE_CAP, input.openMissions) };
}

export function cleanShortText(value: string, min: number, max: number): string | null {
  const text = value.trim().replace(/\s+/g, " ");
  if (text.length < min || text.length > max) return null;
  if (/[<>]/.test(text)) return null;
  return text;
}

export const PLACEHOLDER_MARK = "Placeholder — James will write this himself.";

export function isPlaceholderPrinciple(value: string): boolean {
  return value.trim() === PLACEHOLDER_MARK || value.toLowerCase().includes("placeholder");
}

export function legendMatchScore(input: {
  regionId: string;
  contribution: string;
  legendRegionId: string;
  legendPillar: string;
  interests: string[];
}): number {
  let score = 0;
  if (input.regionId === input.legendRegionId) score += 3;
  if (input.contribution === input.legendPillar) score += 2;
  if (input.interests.includes(input.contribution)) score += 2;
  return score;
}

export function legendPrincipleInvite(input: {
  legendName: string;
  principle: string;
  regionName: string;
  reason: string;
}) {
  return {
    goal: `Apply this principle here: ${input.principle}`,
    legendName: input.legendName,
    principle: input.principle,
    regionName: input.regionName,
    reason: input.reason,
    creditReward: 6,
    invitation: true as const,
  };
}

export function narrateLegendDescent(legendName: string, regionName: string, focus: string) {
  return `The ${legendName} descended to ${regionName} to host ${focus}.`;
}

export function narrateLegendPrinciple(input: {
  personName: string;
  regionName: string;
  legendName: string;
  principle: string;
  work: string;
}) {
  return `Through ${input.personName} in ${input.regionName}, the ${input.legendName}'s principle of ${input.principle.toLowerCase()} ${input.work}.`;
}

export function spreadLabel(legendName: string, count: number, regionName: string) {
  const builders = count === 1 ? "1 new builder" : `${count} new builders`;
  return `The ${legendName} brought ${builders} to ${regionName}.`;
}

export function makeReferralCode(legendId: string, salt: string) {
  const stem = legendId.replace(/^legend-/, "").replace(/[^a-z0-9]/gi, "").slice(0, 8).toUpperCase() || "LEGEND";
  const tail = salt.replace(/[^a-z0-9]/gi, "").slice(-6).toUpperCase() || "INVITE";
  return `EE-${stem}-${tail}`;
}

export type LegendDecisionRecord = {
  situation: string;
  decision: string;
  reasoning: string;
};

export function askLegendStub(input: {
  authorName: string;
  active: boolean;
  principles: string[];
  sayings: string[];
  decisions: LegendDecisionRecord[];
  situation: string;
}) {
  const label = `Legend's interpretation based on ${input.authorName}'s recorded principles.`;
  if (!input.active) {
    return {
      known: false,
      cited: "none",
      label,
      answer: `${label} This Legacy Legend is not active. The record is still a draft, so there is nothing faithful to answer from.`,
    };
  }
  const usable = input.principles.filter((item) => !isPlaceholderPrinciple(item));
  if (usable.length === 0 && input.decisions.length === 0 && input.sayings.filter((item) => !isPlaceholderPrinciple(item)).length === 0) {
    return {
      known: false,
      cited: "none",
      label,
      answer: `${label} The author has not yet recorded principles, decisions, or sayings. The Legend does not know.`,
    };
  }
  const haystack = input.situation.toLowerCase();
  const decision = input.decisions.find((item) =>
    item.situation.toLowerCase().split(/\W+/).some((word) => word.length > 3 && haystack.includes(word)),
  );
  if (decision) {
    return {
      known: true,
      cited: `past decision: ${decision.situation}`,
      label,
      answer: `${label} What I would do: ${decision.decision} I drew on a recorded decision: ${decision.reasoning}`,
    };
  }
  const principle = usable.find((item) =>
    item.toLowerCase().split(/\W+/).some((word) => word.length > 3 && haystack.includes(word)),
  ) ?? usable[0];
  if (principle && usable.some((item) => item.toLowerCase().split(/\W+/).some((word) => word.length > 3 && haystack.includes(word)))) {
    return {
      known: true,
      cited: `principle: ${principle}`,
      label,
      answer: `${label} What I would do: stay with the principle “${principle}” and take the smallest honest step that serves it.`,
    };
  }
  const saying = input.sayings.find((item) => !isPlaceholderPrinciple(item) && haystack.includes(item.toLowerCase().slice(0, 12)));
  if (saying) {
    return {
      known: true,
      cited: `saying: ${saying}`,
      label,
      answer: `${label} What I would do: remember the saying “${saying}” and act in that spirit.`,
    };
  }
  return {
    known: false,
    cited: "none",
    label,
    answer: `${label} This case falls outside the recorded principles, decisions, and sayings. The Legend does not know.`,
  };
}

export function decideLegendStub(input: {
  authorName: string;
  optedIn: boolean;
  scope: string;
  question: string;
  principles: string[];
}) {
  const label = `Legend's interpretation based on ${input.authorName}'s recorded principles.`;
  if (!input.optedIn) {
    return { allowed: false, label, decision: "The Legend decides only for those who invite it, within the scope they set." };
  }
  const principle = input.principles.find((item) => !isPlaceholderPrinciple(item));
  if (!principle) {
    return { allowed: false, label, decision: `${label} No recorded principle covers this decision.` };
  }
  return {
    allowed: true,
    label,
    decision: `${label} Within “${input.scope}”, the stub decision for “${input.question}” is to follow “${principle}”. No real AI was called. The member can override or revert.`,
  };
}

export function covenantCanSave(input: { consent: boolean; principles: string[]; mission: string }) {
  return input.consent && input.principles.filter((item) => item.trim().length >= 3).length >= 3 && input.mission.trim().length >= 8;
}

export function cleanLegendName(value: string): string | null {
  const trimmed = value.trim().replace(/\s+/g, " ");
  const named = trimmed.toLowerCase().startsWith("the legend of ")
    ? trimmed.slice("the legend of ".length).trim()
    : trimmed;
  if (named.length < 2 || named.length > 32) return null;
  if (!/^[\p{L}][\p{L} '’-]*$/u.test(named)) return null;
  return `The Legend of ${named}`;
}

export function principleOverlap(memberPrinciples: string[], other: string): number {
  const words = other.toLowerCase().split(/\W+/).filter((word) => word.length > 3);
  return memberPrinciples.reduce((score, principle) => {
    const text = principle.toLowerCase();
    return score + words.filter((word) => text.includes(word)).length;
  }, 0);
}

export function personalMissionGoal(principle: string, regionName: string) {
  return `Apply your principle “${principle}” in ${regionName}`;
}

export function storyArcFrom(input: {
  legendName: string | null;
  history: { kind: string; summary: string; createdAt: string }[];
  decisions: { situation: string; decision: string }[];
  covenantStatus: string | null;
}) {
  const chapters = [
    { chapter: "Arrival", kinds: ["mentor", "character", "created", "ghost", "legend"] },
    { chapter: "Invitations", kinds: ["mission"] },
    { chapter: "Mentoring", kinds: ["mentor", "level"] },
    { chapter: "Visions", kinds: ["vision"] },
    { chapter: "Decisions", kinds: ["ai"] },
  ];
  const arc = chapters.map((chapter) => ({
    chapter: chapter.chapter,
    title: chapter.chapter === "Arrival" && input.legendName ? input.legendName : chapter.chapter,
    events: input.history
      .filter((item) => chapter.kinds.includes(item.kind))
      .slice()
      .reverse()
      .slice(0, 6)
      .map((item) => ({ when: item.createdAt, summary: item.summary })),
  }));
  arc.push({
    chapter: "Decision Record",
    title: "Decision Record",
    events: input.decisions.slice(0, 6).map((item) => ({
      when: "",
      summary: `${item.situation} · ${item.decision}`,
    })),
  });
  arc.push({
    chapter: "Legacy",
    title: "Toward a Legacy Legend",
    events: [{
      when: "",
      summary: input.covenantStatus === "consented"
        ? "Your Legacy Covenant is written with your consent. It stays inactive until the steward process."
        : "A Legacy Legend is optional. It begins only if you author it and consent.",
    }],
  });
  return arc;
}

export const AI_RATE_LIMIT = 30;
export const AI_RATE_WINDOW_MS = 60_000;

export type AdoptionDirection = "human_to_ai" | "ai_to_human";
export type AdoptionRole = "story" | "mentor" | "operator";
export type AdoptionStatus = "offered" | "active" | "ended";

export function isAdoptionDirection(value: string): value is AdoptionDirection {
  return value === "human_to_ai" || value === "ai_to_human";
}

export function isAdoptionRole(value: string): value is AdoptionRole {
  return value === "story" || value === "mentor" || value === "operator";
}

/** Gold when a human adopts an AI character. Teal when an AI character adopts a human. */
export function adoptionLinkColor(direction: AdoptionDirection): number {
  return direction === "human_to_ai" ? 0xf0c36a : 0x7ee0d2;
}

export function aiDisplayName(name: string): string {
  const trimmed = name.trim();
  return trimmed.startsWith("AI · ") ? trimmed : `AI · ${trimmed}`;
}

export function adoptionStory(input: {
  direction: AdoptionDirection;
  humanName: string;
  aiName: string;
  role: AdoptionRole;
  scope: string;
}): string {
  if (input.direction === "human_to_ai") {
    return `${input.humanName} adopted ${input.aiName} and carries its story forward. Scope: ${input.scope}.`;
  }
  const work = input.role === "operator" ? "operate" : "mentor";
  return `${input.aiName} offered to ${work} for ${input.humanName}. The human set the scope: ${input.scope}.`;
}

/** Half of an AI character's surplus after its own upkeep, in illustrative points. */
export function aiSurplusSupport(pointsEarned: number, upkeepPaid: number): number {
  if (pointsEarned <= upkeepPaid) return 0;
  return Math.floor((pointsEarned - upkeepPaid) / 2);
}

/** Half of a human's upkeep payment, offered as support for an adopted AI, in illustrative points. */
export function humanUpkeepSupport(upkeepPaid: number): number {
  return Math.floor(Math.max(0, upkeepPaid) / 2);
}

export function splitSupport(total: number, count: number): number[] {
  if (count <= 0) return [];
  const safe = Math.max(0, Math.floor(total));
  const base = Math.floor(safe / count);
  const remainder = safe % count;
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
}

export function adoptionCanActivate(input: {
  direction: AdoptionDirection;
  status: AdoptionStatus;
  humanAccepted: boolean;
  scope: string;
}): boolean {
  if (input.status !== "offered" && input.status !== "active") return false;
  if (input.scope.trim().length < 3) return false;
  if (input.direction === "ai_to_human") return input.humanAccepted;
  return true;
}

export type FutureSeed = {
  contributions: number;
  missions: number;
  adoptions: number;
  mentees: number;
  invitations: number;
  points: number;
};

export type FutureHorizon = {
  years: 10 | 50 | 100;
  peopleReached: number;
  generations: number;
  regionsBrightened: number;
  classicUplift: number;
  projection: true;
};

/** Simulation projection only. Not a prediction. */
export function futureImpact(seed: FutureSeed, years: 10 | 50 | 100): FutureHorizon {
  const contributions = Math.max(0, seed.contributions) + Math.floor(Math.max(0, seed.points) / 30);
  const missions = Math.max(0, seed.missions);
  const adoptions = Math.max(0, seed.adoptions);
  const mentees = Math.max(0, seed.mentees);
  const invitations = Math.max(0, seed.invitations);
  const acts = contributions + missions + adoptions + mentees + invitations;
  if (acts === 0) {
    return { years, peopleReached: 0, generations: 0, regionsBrightened: 0, classicUplift: 0, projection: true };
  }
  const generations = Math.max(1, Math.min(Math.floor(years / 8), 1 + mentees + invitations));
  const peopleReached = Math.round(
    (contributions * 3 + missions * 8 + adoptions * 6 + invitations * 5 + mentees * 4) * generations * (years / 10),
  );
  const regionsBrightened = Math.min(24, 1 + missions + Math.floor(contributions / 3) + invitations);
  const classicUplift = Math.min(100, Math.round(regionsBrightened * 2 + peopleReached / Math.max(years, 1)));
  return { years, peopleReached, generations, regionsBrightened, classicUplift, projection: true };
}

export type FutureBranch = {
  id: string;
  name: string;
  weight: number;
  collapsed: boolean;
  chosen: boolean;
  peopleReached: number;
  glow: number;
  hue: number;
  dLat: number;
  dLng: number;
};

export type SimulatedFutures = {
  label: "simulated possible futures";
  quantumClaim: false;
  years: number;
  branches: FutureBranch[];
  chosen: FutureHorizon;
  lowPeople: number;
  highPeople: number;
};

const FUTURE_BRANCHES = [
  { id: "tend", name: "Quiet tending", kind: "contribution", hue: 42, dLat: 1.4, dLng: -1.8 },
  { id: "mission", name: "Mission path", kind: "mission", hue: 28, dLat: -1.6, dLng: 1.2 },
  { id: "adopt", name: "Adoption path", kind: "adopt", hue: 268, dLat: 0.8, dLng: 2.1 },
  { id: "mentor", name: "Mentoring line", kind: "mentor", hue: 168, dLat: -0.6, dLng: -2.2 },
  { id: "invite", name: "Invitation path", kind: "invite", hue: 198, dLat: 2.0, dLng: 0.4 },
] as const;

function choiceBranch(latestChoice: string): string {
  if (latestChoice.includes("mission")) return "mission";
  if (latestChoice.includes("adopt") || latestChoice.includes("ghost")) return "adopt";
  if (latestChoice.includes("mentor")) return "mentor";
  if (latestChoice.includes("spread") || latestChoice.includes("invite") || latestChoice.includes("principle")) return "invite";
  return "tend";
}

function mulberry32(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let next = Math.imul(state ^ (state >>> 15), 1 | state);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function seedHash(seed: FutureSeed, years: number, salt: number): number {
  return (
    seed.contributions * 73856093 ^
    seed.missions * 19349663 ^
    seed.adoptions * 83492791 ^
    seed.mentees * 417293 ^
    seed.invitations * 12289 ^
    seed.points * 97 ^
    years * 13 ^
    salt
  );
}

/** Several Monte Carlo runs. Labeled simulated possible futures. Not quantum computation. */
export function simulatedFutures(seed: FutureSeed, years: number, latestChoice: string): SimulatedFutures {
  const horizon: 10 | 50 | 100 = years >= 100 ? 100 : years >= 50 ? 50 : 10;
  const chosenId = choiceBranch(latestChoice);
  const weights = FUTURE_BRANCHES.map((branch) => {
    const count =
      branch.id === "tend" ? seed.contributions + Math.floor(seed.points / 30)
      : branch.id === "mission" ? seed.missions
      : branch.id === "adopt" ? seed.adoptions
      : branch.id === "mentor" ? seed.mentees
      : seed.invitations;
    const boost = branch.id === chosenId ? 2 : 0;
    return Math.max(0.04, count + boost + 0.2);
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const branches: FutureBranch[] = FUTURE_BRANCHES.map((branch, index) => {
    const rand = mulberry32(seedHash(seed, years, index + 1));
    let people = 0;
    const runs = 24;
    for (let run = 0; run < runs; run += 1) {
      const jittered: FutureSeed = {
        contributions: Math.max(0, Math.round(seed.contributions * (0.8 + rand() * 0.5))),
        missions: Math.max(0, seed.missions + (rand() > 0.72 ? 1 : 0)),
        adoptions: seed.adoptions,
        mentees: seed.mentees,
        invitations: seed.invitations,
        points: Math.max(0, Math.round(seed.points * (0.85 + rand() * 0.3))),
      };
      people += futureImpact(jittered, horizon).peopleReached;
    }
    const weight = weights[index] / total;
    const mean = Math.round(people / runs);
    return {
      id: branch.id,
      name: branch.name,
      weight,
      collapsed: weight < 0.12 && branch.id !== chosenId,
      chosen: branch.id === chosenId,
      peopleReached: mean,
      glow: futureGlowSpread(years, mean) * (branch.id === chosenId ? 1 : 0.45),
      hue: branch.hue,
      dLat: branch.dLat,
      dLng: branch.dLng,
    };
  });
  const chosenBranch = branches.find((branch) => branch.chosen) ?? branches[0];
  const chosenBase = futureImpact(seed, horizon);
  const people = branches.map((branch) => branch.peopleReached);
  return {
    label: "simulated possible futures",
    quantumClaim: false,
    years,
    branches,
    chosen: { ...chosenBase, peopleReached: chosenBranch.peopleReached },
    lowPeople: Math.min(...people),
    highPeople: Math.max(...people),
  };
}

export function futureGlowSpread(years: number, peopleReached: number): number {
  const yearPart = Math.min(1, Math.max(0, years) / 100);
  const reachPart = Math.min(1, Math.max(0, peopleReached) / 400);
  return Math.min(1, 0.12 + yearPart * 0.62 + reachPart * 0.26);
}

export function nextRateWindow(
  now: number,
  windowStart: number | null,
  hits: number,
  limit = AI_RATE_LIMIT,
  windowMs = AI_RATE_WINDOW_MS,
): { allowed: boolean; windowStart: number; hits: number } {
  if (windowStart === null || now - windowStart >= windowMs) {
    return { allowed: true, windowStart: now, hits: 1 };
  }
  if (hits >= limit) return { allowed: false, windowStart, hits };
  return { allowed: true, windowStart, hits: hits + 1 };
}
