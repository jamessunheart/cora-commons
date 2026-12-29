import type { Stage } from "./game";
import type { LevelId, PillarId } from "./simulation";

export type HistoryItem = {
  id: number;
  kind: string;
  summary: string;
  pointsDelta: number;
  creditsDelta: number;
  createdAt: string;
};

export type PlayerAvatar = {
  name: string;
  regionId: string;
  regionName: string;
  contribution: string;
  contributionLabel: string;
  stage: Stage;
  levelId: LevelId;
  levelLabel: string;
  points: number;
  credits: number;
  playForMe: boolean;
  operatorOn: boolean;
  operatorChoice: boolean;
  operatorMode: "human" | "assisted" | "autonomous";
  operatorTrust: number;
  operatorName: string;
  upkeepPaid: number;
  lat: number;
  lng: number;
  mentorId: string;
  mentorIds: string[];
  offersMentor: boolean;
  memberId: string;
  characterName: string | null;
  characterRole: string | null;
};

export type WorldMember = {
  id: string;
  name: string;
  regionId: string;
  regionName: string;
  lat: number;
  lng: number;
  stage: Stage;
  levelId: LevelId;
  points: number;
  mentorId: string;
  example: boolean;
};

export type WorldVision = {
  id: string;
  title: string;
  regionId: string;
  regionName: string;
  lat: number;
  lng: number;
  pillar: PillarId;
  pillarLabel: string;
  support: number;
  supportedByMe: boolean;
  example: boolean;
};

export type MentorView = {
  id: string;
  name: string;
  kind: "human" | "ai";
  home: string;
  blurb: string;
  example: boolean;
  lat: number;
  lng: number;
  operatorName: string | null;
  creditsEarned: number;
  upkeepPaid: number;
  surplusToFund: number;
  earnPerMinute: number;
  upkeepPerMinute: number;
  selfSustaining: boolean;
  freeToMembers: boolean;
  operatorMode: "human" | "assisted" | "autonomous";
  operatorTrust: number;
};

export type BondView = {
  mentorId: string;
  mentorName: string;
  menteeId: string;
  menteeName: string;
  fromLat: number;
  fromLng: number;
  toLat: number;
  toLng: number;
  example: boolean;
};

export type MilestoneView = {
  id: string;
  label: string;
  levelId: LevelId;
  checked: boolean;
  mentorConfirms: boolean;
};

export type CharacterView = {
  id: string;
  name: string;
  role: string;
  level: string;
  story: string;
  home: string;
  example: boolean;
  mine: boolean;
  lat: number;
  lng: number;
  regionName: string;
};

export type WorldSnapshot = {
  illustrative: true;
  signedIn: boolean;
  localFallback: boolean;
  introSeen: boolean;
  agreedAt: string | null;
  characterName: string | null;
  characterRole: string | null;
  avatar: PlayerAvatar | null;
  history: HistoryItem[];
  earnedWhileAway: { points: number; upkeep: number; toFund: number; toOperator: number } | null;
  fund: { points: number; credits: number; operatorPoints: number };
  oneMentor: {
    selfFunding: boolean;
    freeToMembers: boolean;
    creditsEarned: number;
    upkeepPaid: number;
    surplusToFund: number;
    earnPerMinute: number;
    upkeepPerMinute: number;
  };
  sustainability: {
    earnPerMinute: number;
    upkeepPerMinute: number;
    ratio: number;
    sustainable: boolean;
    includesExamples: boolean;
  };
  crossover: { earnPerMinute: number; upkeepPerMinute: number; coversUpkeep: boolean };
  members: WorldMember[];
  visions: WorldVision[];
  mentors: MentorView[];
  bonds: BondView[];
  milestones: MilestoneView[];
  characters: CharacterView[];
  mentees: { id: string; name: string; levelId: LevelId; milestones: MilestoneView[] }[];
  operatorLog: { summary: string; toOperator: number; toFund: number }[];
  drones: {
    id: string;
    parentId: string | null;
    name: string;
    depth: number;
    trust: number;
    mode: "human" | "assisted" | "autonomous";
    task: string;
    creditsEarned: number;
    upkeepPaid: number;
    reverted: boolean;
    example: boolean;
  }[];
  droneActions: { id: number; nodeId: string; summary: string; reverted: boolean }[];
  memberOperator: {
    name: string;
    mode: "human" | "assisted" | "autonomous";
    trust: number;
    honestContributions: number;
    charterCompliance: number;
    feedback: number;
    allowedModes: ("human" | "assisted" | "autonomous")[];
  } | null;
  events: { summary: string; example: boolean }[];
  realMembers: number;
  visionSupport: number;
  realPoints: number;
  consent: {
    mentorGuide: boolean;
    operatorAct: boolean;
    droneObserve: boolean;
    autonomous: boolean;
    missions: boolean;
  };
  missions: {
    id: string;
    goal: string;
    regionId: string;
    regionName: string;
    pillar: string;
    pillarLabel: string;
    creditReward: number;
    status: string;
    example: boolean;
  }[];
  needs: { regionId: string; name: string; lat: number; lng: number; glow: number; need: number }[];
  optimization: { score: number; history: number[] };
  heartbeat: { paused: boolean; lastTickAt: string | null; summary: string; on: boolean };
  news: {
    date: string;
    headline: string;
    missions: string[];
    rising: string[];
    spotlight: string;
    trend: number[];
    example: boolean;
  } | null;
  narration: string[];
  heartbeatLog: { id: number; summary: string; reverted: boolean }[];
  ghosts: {
    id: string;
    kind: "legend" | "ghost";
    inspiredBy: string | null;
    name: string;
    label: string;
    regionId: string;
    regionName: string;
    lat: number;
    lng: number;
    role: string;
    focus: string;
    credits: number;
    points: number;
    attached: boolean;
    onMission: boolean;
    resonance: number;
    principles: string[];
    resonanceMap: { personName: string; regionName: string; principle: string; work: string; example: boolean }[];
  }[];
  legendGuide: string | null;
  legendName: string | null;
  storyArc: { chapter: string; title: string; events: { when: string; summary: string }[] }[];
  principleInvites: {
    id: string;
    legendId: string;
    legendName: string;
    principle: string;
    regionId: string;
    regionName: string;
    reason: string;
    goal: string;
    creditReward: number;
    status: string;
    example: boolean;
  }[];
  resonanceThreads: {
    legendId: string;
    legendName: string;
    fromLat: number;
    fromLng: number;
    toLat: number;
    toLng: number;
    personName: string;
    regionName: string;
    principle: string;
    example: boolean;
  }[];
  spreads: {
    id: string;
    legendId: string;
    legendName: string;
    inviterName: string;
    inviterRegionName: string;
    principle: string;
    referralCode: string;
    newcomerName: string | null;
    newcomerRegionName: string | null;
    status: string;
    example: boolean;
    label: string;
  }[];
  spreadLines: {
    fromLat: number;
    fromLng: number;
    toLat: number;
    toLng: number;
    label: string;
    example: boolean;
  }[];
  covenant: {
    id: string;
    authorName: string;
    legendName: string;
    principles: string[];
    mission: string;
    voice: string;
    boundaries: string;
    stewards: string;
    sayings: string[];
    decisions: { situation: string; decision: string; reasoning: string }[];
    consent: boolean;
    status: string;
    example: boolean;
    active: boolean;
    label: string;
    mine: boolean;
  } | null;
  sunheartExample: {
    id: string;
    authorName: string;
    legendName: string;
    principles: string[];
    mission: string;
    voice: string;
    boundaries: string;
    stewards: string;
    status: string;
    active: boolean;
    label: string;
  };
  legendAsks: { id: number; situation: string; answer: string; cited: string }[];
  legendDecisions: {
    id: number;
    question: string;
    decision: string;
    scope: string;
    reverted: boolean;
    overridden: boolean;
  }[];
  decisionScope: { scope: string; projectName: string | null; optedIn: boolean } | null;
};
