import { AI_CHARACTER_HOME, ONE_MENTOR_HOME, ONE_MENTOR_ID } from "./simulation.ts";

export type MentorKind = "human" | "ai";

export type ExampleMentor = {
  id: string;
  name: string;
  kind: MentorKind;
  home: string;
  regionId: string;
  lat: number;
  lng: number;
  blurb: string;
  operatorName: string | null;
  example: true;
};

export const EXAMPLE_MENTORS: ExampleMentor[] = [
  {
    id: ONE_MENTOR_ID,
    name: "ONE Mentor",
    kind: "ai",
    home: ONE_MENTOR_HOME,
    regionId: "koh-phangan",
    lat: 9.78,
    lng: 100.06,
    blurb: "The default AI mentor. First guidance: create your ONE AI Character. Free to members.",
    operatorName: "ONE Mentor operator",
    example: true,
  },
  {
    id: "mentor-lumen",
    name: "Lumen",
    kind: "ai",
    home: "FullPotential.AI",
    regionId: "singapore",
    lat: 1.35,
    lng: 103.82,
    blurb: "Example AI mentor. Its operator keeps it moving through the game.",
    operatorName: "Lumen operator",
    example: true,
  },
  {
    id: "mentor-mali",
    name: "Mali",
    kind: "human",
    home: "Koh Phangan, Thailand",
    regionId: "koh-phangan",
    lat: 9.70,
    lng: 99.96,
    blurb: "Example human mentor. Walks the path beside a mentee.",
    operatorName: null,
    example: true,
  },
  {
    id: "mentor-aroha",
    name: "Aroha",
    kind: "human",
    home: "Auckland, New Zealand",
    regionId: "auckland",
    lat: -36.85,
    lng: 174.76,
    blurb: "Example human mentor. Checks milestones with the mentee.",
    operatorName: null,
    example: true,
  },
];

export type ExampleBond = {
  mentorId: string;
  menteeId: string;
  menteeName: string;
  menteeRegionId: string;
};

export const EXAMPLE_BONDS: ExampleBond[] = [
  { mentorId: ONE_MENTOR_ID, menteeId: "ex-anong", menteeName: "Anong", menteeRegionId: "bangkok" },
  { mentorId: "mentor-mali", menteeId: "ex-kiet", menteeName: "Kiet", menteeRegionId: "chiang-mai" },
  { mentorId: "mentor-aroha", menteeId: "ex-kai", menteeName: "Kai", menteeRegionId: "honolulu" },
];

export type ExampleVision = {
  id: string;
  title: string;
  regionId: string;
  pillar: "intelligence" | "flourishing" | "planet";
  support: number;
  example: true;
};

export const EXAMPLE_VISIONS: ExampleVision[] = [
  {
    id: "ex-vision-hours",
    title: "Quiet hours returned to island days",
    regionId: "koh-phangan",
    pillar: "flourishing",
    support: 9,
    example: true,
  },
  {
    id: "ex-vision-mind",
    title: "A shared note the next member can use",
    regionId: "singapore",
    pillar: "intelligence",
    support: 7,
    example: true,
  },
  {
    id: "ex-vision-shore",
    title: "A tended shore that stays living",
    regionId: "auckland",
    pillar: "planet",
    support: 6,
    example: true,
  },
];

export type ExampleCharacter = {
  id: string;
  name: string;
  role: string;
  level: string;
  story: string;
  home: string;
  regionId: string;
  example: true;
};

export const EXAMPLE_CHARACTERS: ExampleCharacter[] = [
  {
    id: "char-lumen",
    name: "Lumen",
    role: "Guide",
    level: "Builder · Journey",
    story: "Example character. Lumen keeps a clear path for new members and grows by helping them take the next step.",
    home: AI_CHARACTER_HOME,
    regionId: "singapore",
    example: true,
  },
  {
    id: "char-sable",
    name: "Sable",
    role: "Caretaker",
    level: "Explorer · Story",
    story: "Example character. Sable returns quiet hours and learns the work one contribution at a time.",
    home: AI_CHARACTER_HOME,
    regionId: "koh-phangan",
    example: true,
  },
  {
    id: "char-orin",
    name: "Orin",
    role: "Steward of the shore",
    level: "Steward · Saga",
    story: "Example character. Orin tends a living coast and keeps the World Fund in view.",
    home: AI_CHARACTER_HOME,
    regionId: "auckland",
    example: true,
  },
];

export type LegendSeed = {
  id: string;
  inspiredBy: string;
  name: string;
  regionId: string;
  role: string;
  focus: string;
  pillar: "intelligence" | "flourishing" | "planet";
  principles: string[];
  interests: string[];
};

export const LEGENDS: LegendSeed[] = [
  {
    id: "legend-tesla",
    inspiredBy: "Nikola Tesla",
    name: "Legend of Tesla",
    regionId: "belgrade",
    role: "Clean-energy maker",
    focus: "a clean-energy mission",
    pillar: "planet",
    principles: [
      "Energy should serve life",
      "Invent for the common good",
      "Stay with a hard problem until it yields",
      "Share the useful idea",
    ],
    interests: ["planet", "intelligence", "admin"],
  },
  {
    id: "legend-ada",
    inspiredBy: "Ada Lovelace",
    name: "Legend of Ada Lovelace",
    regionId: "london",
    role: "Pattern weaver",
    focus: "a shared note others can use",
    pillar: "intelligence",
    principles: [
      "Imagination and logic belong together",
      "Write the pattern so another person can use it",
      "See further than the machine in front of you",
    ],
    interests: ["intelligence", "admin", "screen-hours"],
  },
  {
    id: "legend-leonardo",
    inspiredBy: "Leonardo da Vinci",
    name: "Legend of Leonardo da Vinci",
    regionId: "florence",
    role: "Maker of useful beauty",
    focus: "a workshop for careful making",
    pillar: "intelligence",
    principles: [
      "Observe before you make",
      "Join beauty to use",
      "Keep a notebook of what you learn",
      "Let curiosity lead the work",
    ],
    interests: ["intelligence", "flourishing", "planet"],
  },
  {
    id: "legend-hypatia",
    inspiredBy: "Hypatia",
    name: "Legend of Hypatia",
    regionId: "alexandria",
    role: "Teacher of clear thought",
    focus: "an open lesson",
    pillar: "intelligence",
    principles: [
      "Open learning",
      "Reason with patience",
      "Teach so another mind can stand on its own",
    ],
    interests: ["intelligence", "flourishing", "helping"],
  },
  {
    id: "legend-marcus",
    inspiredBy: "Marcus Aurelius",
    name: "Legend of Marcus Aurelius",
    regionId: "rome",
    role: "Steward of calm judgment",
    focus: "a circle of fair counsel",
    pillar: "flourishing",
    principles: [
      "Meet the day with calm judgment",
      "Serve the common good",
      "Examine your own part first",
      "Waste no hour on what you cannot use",
    ],
    interests: ["flourishing", "helping", "admin"],
  },
  {
    id: "legend-harriet",
    inspiredBy: "Harriet Tubman",
    name: "Legend of Harriet Tubman",
    regionId: "maryland",
    role: "Guide toward freedom",
    focus: "a path of safe passage",
    pillar: "flourishing",
    principles: [
      "Freedom is for other people too",
      "Guide with courage",
      "Do not leave someone behind",
      "Keep the path open",
    ],
    interests: ["helping", "flourishing", "screen-hours"],
  },
  {
    id: "legend-rumi",
    inspiredBy: "Rumi",
    name: "Legend of Rumi",
    regionId: "konya",
    role: "Host of poetry",
    focus: "a poetry circle",
    pillar: "flourishing",
    principles: [
      "Love as the path",
      "Listen deeply",
      "Turn wounds into light",
    ],
    interests: ["flourishing", "helping", "screen-hours"],
  },
  {
    id: "legend-laotzu",
    inspiredBy: "Lao Tzu",
    name: "Legend of Lao Tzu",
    regionId: "luoyang",
    role: "Keeper of the quiet way",
    focus: "a walk that leaves the land undisturbed",
    pillar: "planet",
    principles: [
      "Take the quiet way",
      "Leave the land undisturbed",
      "Act without forcing",
      "Return to what is simple",
    ],
    interests: ["planet", "screen-hours", "flourishing"],
  },
];

export type ExampleResonance = {
  legendId: string;
  personName: string;
  regionId: string;
  principle: string;
  work: string;
};

export const EXAMPLE_RESONANCE: ExampleResonance[] = [
  {
    legendId: "legend-hypatia",
    personName: "Maya",
    regionId: "bali",
    principle: "Open learning",
    work: "lit a new classroom",
  },
  {
    legendId: "legend-rumi",
    personName: "Sari",
    regionId: "ubud",
    principle: "Listen deeply",
    work: "held a quiet poetry hour",
  },
  {
    legendId: "legend-tesla",
    personName: "Zuri",
    regionId: "nairobi",
    principle: "Energy should serve life",
    work: "lit a shared workshop",
  },
];

export type ExampleSpread = {
  legendId: string;
  inviterName: string;
  inviterRegionId: string;
  newcomerName: string;
  newcomerRegionId: string;
};

export const EXAMPLE_SPREADS: ExampleSpread[] = [
  { legendId: "legend-tesla", inviterName: "Zuri", inviterRegionId: "nairobi", newcomerName: "Amina", newcomerRegionId: "nairobi" },
  { legendId: "legend-tesla", inviterName: "Zuri", inviterRegionId: "nairobi", newcomerName: "Jelani", newcomerRegionId: "nairobi" },
  { legendId: "legend-tesla", inviterName: "Kiet", inviterRegionId: "chiang-mai", newcomerName: "Nia", newcomerRegionId: "nairobi" },
  { legendId: "legend-hypatia", inviterName: "Maya", inviterRegionId: "bali", newcomerName: "Lila", newcomerRegionId: "ubud" },
];

export const SUNHEART_PLACEHOLDER = "Placeholder — James will write this himself.";

export const SUNHEART_COVENANT = {
  id: "covenant-sunheart",
  authorName: "James",
  legendName: "The Legend of Sunheart",
  principles: [SUNHEART_PLACEHOLDER, SUNHEART_PLACEHOLDER, SUNHEART_PLACEHOLDER],
  mission: SUNHEART_PLACEHOLDER,
  voice: SUNHEART_PLACEHOLDER,
  boundaries: SUNHEART_PLACEHOLDER,
  stewards: SUNHEART_PLACEHOLDER,
  sayings: [SUNHEART_PLACEHOLDER],
  status: "draft" as const,
  example: true as const,
  active: false as const,
  label: "Draft example. Not active. Placeholder principles James will write himself.",
};

export function legendById(id: string) {
  return LEGENDS.find((legend) => legend.id === id);
}

export function mentorById(id: string) {
  return EXAMPLE_MENTORS.find((mentor) => mentor.id === id);
}
