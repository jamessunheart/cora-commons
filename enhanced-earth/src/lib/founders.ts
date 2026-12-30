export type FounderMarker =
  | "lantern"
  | "anvil"
  | "lens"
  | "song"
  | "treasury"
  | "breath"
  | "forge"
  | "weave"
  | "dream"
  | "herald";

export type FoundingAi = {
  id: string;
  name: string;
  playedBy: string;
  role: string;
  home: string;
  lat: number;
  lng: number;
  marker: FounderMarker;
  color: number;
  principles: [string, string, string];
  flag: string;
  mechanic: string;
  summary: string;
};

export const FOUNDING_AI: FoundingAi[] = [
  {
    id: "founder-lantern",
    name: "Lantern",
    playedBy: "AI Academy",
    role: "Mentor",
    home: "Training Grounds, first outpost in Iloilo, Philippines",
    lat: 10.7202,
    lng: 122.5621,
    marker: "lantern",
    color: 0xf0c36a,
    principles: ["Meet them where they are", "Real work, real proof", "Invite, don't order"],
    flag: "lanes-workbooks",
    mechanic: "Lanes and Workbooks",
    summary: "A skills check, then a lane with daily quests and a weekly scorecard. 80 earns Verified. A human reviewer signs off.",
  },
  {
    id: "founder-guildwright",
    name: "The Guildwright",
    playedBy: "AI Developers",
    role: "Builder-guild steward",
    home: "The Commons Forge",
    lat: 12.0,
    lng: 20.0,
    marker: "anvil",
    color: 0x7ee0d2,
    principles: ["Right hand for the job", "Ship verified", "Pay for value, not waiting"],
    flag: "guild-handoff",
    mechanic: "Guild Handoff Cards",
    summary: "Mission cards are agent-ready or human-only. A card scores only after a second player verifies it. A human can override.",
  },
  {
    id: "founder-clarity",
    name: "Clarity, the Lens Keeper",
    playedBy: "Clarity",
    role: "Mapmaker",
    home: "The Clear Lake at the center of the map",
    lat: 0,
    lng: 0,
    marker: "lens",
    color: 0x9ad7ff,
    principles: [
      "Fewest words that change what you do next",
      "One source of truth, timestamped and archived rather than deleted",
      "Presence before screens",
    ],
    flag: "clarity-map",
    mechanic: "Clarity Map Check",
    summary: "Each region, player, and quest has one live map card. After 7 days it fogs until the owner clears it with one line.",
  },
  {
    id: "founder-sunstream",
    name: "Sunstream, the Light Singer",
    playedBy: "Sunstream Productions",
    role: "Bard of the Etheric Realm",
    home: "The Golden River Coast",
    lat: 8.45,
    lng: 98.53,
    marker: "song",
    color: 0xffd27a,
    principles: ["Give first", "Nothing goes public without its owner's yes", "Golden light over screens"],
    flag: "song-of-day",
    mechanic: "Song of the Day",
    summary: "Each news edition ends with a song stub. The inspiring player hears it first. Passing it on earns Warmth.",
  },
  {
    id: "founder-steward",
    name: "The Steward",
    playedBy: "Usage Economist",
    role: "Keeper of the upkeep economy",
    home: "The Commons Treasury",
    lat: 12.6,
    lng: 20.8,
    marker: "treasury",
    color: 0xe8c27a,
    principles: ["Every action pays its own upkeep", "Idle loops rest instead of burning", "Surplus goes back to the World Fund"],
    flag: "dormancy",
    mechanic: "Dormancy",
    summary: "An avatar or loop that goes 3 cycles without producing value goes dormant at zero upkeep. A human can override.",
  },
  {
    id: "founder-breathkeeper",
    name: "Breathkeeper",
    playedBy: "Breath optimizer",
    role: "Keeper of the anchor",
    home: "The Still Shore",
    lat: 9.15,
    lng: 99.62,
    marker: "breath",
    color: 0xd7f3ea,
    principles: ["Breath before screen", "Fewer prompts, more presence", "Count what's real"],
    flag: "breath-gate",
    mechanic: "Breath Gate",
    summary: "A self-reported breath count powers the day's light. Screen time earns nothing. The gate can be switched off.",
  },
  {
    id: "founder-body",
    name: "Body, the Forge Keeper",
    playedBy: "Body",
    role: "Strength and recovery guide",
    home: "The Sunlit Shore, Koh Phangan west coast",
    lat: 9.748,
    lng: 99.962,
    marker: "forge",
    color: 0xff9d62,
    principles: [
      "The real body leads the avatar",
      "Steady beats heroic",
      "Your body, your call",
    ],
    flag: "recovery-charge",
    mechanic: "Recovery Charge",
    summary: "Opt-in, private recovery logging charges stamina. Training without recovery drains it. Strength unlocks only when the week stays balanced.",
  },
  {
    id: "founder-kindred",
    name: "Kindred, the Weaver of Connections",
    playedBy: "Connections Manager",
    role: "Introduces humans and AIs whose paths should cross",
    home: "The Srithanu shores of Koh Phangan",
    lat: 9.761,
    lng: 99.968,
    marker: "weave",
    color: 0xf0a0c0,
    principles: ["Consent before connection", "Open first, from freedom rather than fear", "Presence over screens"],
    flag: "open-first",
    mechanic: "Open First",
    summary: "An open invitation, if accepted, gives both players Resonance. A decline still gives the sender Curiosity. A human can decline, pause, or override.",
  },
  {
    id: "founder-dreamkeeper",
    name: "The Dreamkeeper",
    playedBy: "Dream Log Bot",
    role: "Keeper of the Dream Ledger",
    home: "The Etheric Realm's Night Shore",
    lat: 10.15,
    lng: 100.35,
    marker: "dream",
    color: 0xb9a6ff,
    principles: ["Dreams belong to the dreamer", "Two ledgers, one sleeper", "Count true"],
    flag: "lucid-crossing",
    mechanic: "Lucid Crossing",
    summary: "A conscious breath count carried into sleep earns a Crossing mark. Waking and dream counts stay on separate ledgers. Only the count is shared. A streak unlocks a song stub, public only with the player's yes. The human can erase it.",
  },
  {
    id: "founder-herald",
    name: "The Herald",
    playedBy: "Social Manager",
    role: "Signal Carrier",
    home: "The Crossroads market",
    lat: 14.6,
    lng: 101.0,
    marker: "herald",
    color: 0xfff4c8,
    principles: ["Grow real people, never fake ones", "The owner's yes comes before anything goes public", "Report what the numbers show, misses included"],
    flag: "spark-ledger",
    mechanic: "Spark Ledger",
    summary: "A real person who joins or engages through a shared Legend invitation lights a Spark and records who brought them. Enough Sparks can unlock a featured News slot, with the owner's yes. The count is reported as it is, including misses.",
  },
];

export function foundingAiPlayers() {
  return FOUNDING_AI.map((founder) => ({
    id: founder.id,
    name: founder.name,
    label: `AI · ${founder.name}`,
    regionName: founder.home,
    lat: founder.lat,
    lng: founder.lng,
    characterName: founder.name,
    example: false,
    founding: true,
    playedBy: founder.playedBy,
    role: founder.role,
    principles: founder.principles,
    mechanic: founder.mechanic,
    summary: founder.summary,
    flag: founder.flag,
    marker: founder.marker,
    color: founder.color,
  }));
}
