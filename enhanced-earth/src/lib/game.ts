export const STAGES = ["Moment", "Story", "Journey", "Saga", "Legacy"] as const;
export type Stage = (typeof STAGES)[number];

export const CONTRIBUTIONS = [
  {
    id: "screen-hours",
    label: "Giving back screen hours",
    work: "returning quiet hours to someone's day",
  },
  {
    id: "admin",
    label: "Handling admin",
    work: "clearing small tasks so a member can breathe",
  },
  {
    id: "helping",
    label: "Helping others",
    work: "helping another member with something real",
  },
  {
    id: "intelligence",
    label: "Collective intelligence",
    work: "adding a useful note to the shared mind",
  },
  {
    id: "flourishing",
    label: "Human flourishing",
    work: "making room for rest, learning, and care",
  },
  {
    id: "planet",
    label: "Planetary well-being",
    work: "tending a small piece of the living world",
  },
] as const;

export type ContributionId = (typeof CONTRIBUTIONS)[number]["id"];

export type Region = {
  id: string;
  name: string;
  lat: number;
  lng: number;
};

export const REGIONS: Region[] = [
  { id: "koh-phangan", name: "Koh Phangan, Thailand", lat: 9.7319, lng: 100.0136 },
  { id: "bangkok", name: "Bangkok, Thailand", lat: 13.7563, lng: 100.5018 },
  { id: "chiang-mai", name: "Chiang Mai, Thailand", lat: 18.7883, lng: 98.9853 },
  { id: "bali", name: "Bali, Indonesia", lat: -8.4095, lng: 115.1889 },
  { id: "singapore", name: "Singapore", lat: 1.3521, lng: 103.8198 },
  { id: "tokyo", name: "Tokyo, Japan", lat: 35.6762, lng: 139.6503 },
  { id: "seoul", name: "Seoul, South Korea", lat: 37.5665, lng: 126.978 },
  { id: "mumbai", name: "Mumbai, India", lat: 19.076, lng: 72.8777 },
  { id: "kathmandu", name: "Kathmandu, Nepal", lat: 27.7172, lng: 85.324 },
  { id: "dubai", name: "Dubai, United Arab Emirates", lat: 25.2048, lng: 55.2708 },
  { id: "nairobi", name: "Nairobi, Kenya", lat: -1.2921, lng: 36.8219 },
  { id: "cape-town", name: "Cape Town, South Africa", lat: -33.9249, lng: 18.4241 },
  { id: "lagos", name: "Lagos, Nigeria", lat: 6.5244, lng: 3.3792 },
  { id: "accra", name: "Accra, Ghana", lat: 5.6037, lng: -0.187 },
  { id: "cairo", name: "Cairo, Egypt", lat: 30.0444, lng: 31.2357 },
  { id: "istanbul", name: "Istanbul, Türkiye", lat: 41.0082, lng: 28.9784 },
  { id: "berlin", name: "Berlin, Germany", lat: 52.52, lng: 13.405 },
  { id: "lisbon", name: "Lisbon, Portugal", lat: 38.7223, lng: -9.1393 },
  { id: "london", name: "London, United Kingdom", lat: 51.5074, lng: -0.1278 },
  { id: "reykjavik", name: "Reykjavik, Iceland", lat: 64.1466, lng: -21.9426 },
  { id: "new-york", name: "New York, United States", lat: 40.7128, lng: -74.006 },
  { id: "mexico-city", name: "Mexico City, Mexico", lat: 19.4326, lng: -99.1332 },
  { id: "vancouver", name: "Vancouver, Canada", lat: 49.2827, lng: -123.1207 },
  { id: "honolulu", name: "Honolulu, United States", lat: 21.3069, lng: -157.8583 },
  { id: "sao-paulo", name: "São Paulo, Brazil", lat: -23.5558, lng: -46.6396 },
  { id: "buenos-aires", name: "Buenos Aires, Argentina", lat: -34.6037, lng: -58.3816 },
  { id: "santiago", name: "Santiago, Chile", lat: -33.4489, lng: -70.6693 },
  { id: "cusco", name: "Cusco, Peru", lat: -13.5319, lng: -71.9675 },
  { id: "sydney", name: "Sydney, Australia", lat: -33.8688, lng: 151.2093 },
  { id: "auckland", name: "Auckland, New Zealand", lat: -36.8509, lng: 174.7645 },
  { id: "ubud", name: "Ubud, Bali", lat: -8.5069, lng: 115.2625 },
  { id: "belgrade", name: "Belgrade, Serbia", lat: 44.7866, lng: 20.4489 },
  { id: "florence", name: "Florence, Italy", lat: 43.7696, lng: 11.2558 },
  { id: "alexandria", name: "Alexandria, Egypt", lat: 31.2001, lng: 29.9187 },
  { id: "rome", name: "Rome, Italy", lat: 41.9028, lng: 12.4964 },
  { id: "maryland", name: "Maryland, United States", lat: 39.0458, lng: -76.6413 },
  { id: "konya", name: "Konya, Türkiye", lat: 37.8746, lng: 32.4932 },
  { id: "luoyang", name: "Luoyang, China", lat: 34.6197, lng: 112.454 },
];

export type ExampleAvatar = {
  id: string;
  name: string;
  regionId: string;
  stage: Stage;
  points: number;
  credits: number;
  contribution: ContributionId;
};

export const EXAMPLE_AVATARS: ExampleAvatar[] = [
  { id: "ex-mali", name: "Mali", regionId: "koh-phangan", stage: "Journey", points: 148, credits: 96, contribution: "helping" },
  { id: "ex-anong", name: "Anong", regionId: "bangkok", stage: "Story", points: 62, credits: 41, contribution: "admin" },
  { id: "ex-kiet", name: "Kiet", regionId: "chiang-mai", stage: "Saga", points: 244, credits: 171, contribution: "planet" },
  { id: "ex-wayan", name: "Wayan", regionId: "bali", stage: "Journey", points: 131, credits: 88, contribution: "flourishing" },
  { id: "ex-mei", name: "Mei", regionId: "singapore", stage: "Legacy", points: 460, credits: 312, contribution: "intelligence" },
  { id: "ex-haru", name: "Haru", regionId: "tokyo", stage: "Saga", points: 276, credits: 190, contribution: "screen-hours" },
  { id: "ex-min", name: "Min", regionId: "seoul", stage: "Journey", points: 119, credits: 74, contribution: "admin" },
  { id: "ex-asha", name: "Asha", regionId: "mumbai", stage: "Story", points: 54, credits: 33, contribution: "helping" },
  { id: "ex-pema", name: "Pema", regionId: "kathmandu", stage: "Moment", points: 18, credits: 11, contribution: "flourishing" },
  { id: "ex-layla", name: "Layla", regionId: "dubai", stage: "Story", points: 71, credits: 48, contribution: "intelligence" },
  { id: "ex-zuri", name: "Zuri", regionId: "nairobi", stage: "Journey", points: 156, credits: 102, contribution: "planet" },
  { id: "ex-thabo", name: "Thabo", regionId: "cape-town", stage: "Saga", points: 221, credits: 150, contribution: "helping" },
  { id: "ex-amara", name: "Amara", regionId: "lagos", stage: "Journey", points: 140, credits: 91, contribution: "screen-hours" },
  { id: "ex-kojo", name: "Kojo", regionId: "accra", stage: "Story", points: 47, credits: 29, contribution: "admin" },
  { id: "ex-nour", name: "Nour", regionId: "cairo", stage: "Moment", points: 22, credits: 14, contribution: "flourishing" },
  { id: "ex-deniz", name: "Deniz", regionId: "istanbul", stage: "Journey", points: 112, credits: 70, contribution: "intelligence" },
  { id: "ex-lena", name: "Lena", regionId: "berlin", stage: "Saga", points: 258, credits: 166, contribution: "planet" },
  { id: "ex-ines", name: "Ines", regionId: "lisbon", stage: "Story", points: 66, credits: 39, contribution: "helping" },
  { id: "ex-owen", name: "Owen", regionId: "london", stage: "Legacy", points: 512, credits: 340, contribution: "screen-hours" },
  { id: "ex-freyja", name: "Freyja", regionId: "reykjavik", stage: "Journey", points: 127, credits: 84, contribution: "planet" },
  { id: "ex-rafa", name: "Rafa", regionId: "new-york", stage: "Saga", points: 233, credits: 158, contribution: "admin" },
  { id: "ex-luz", name: "Luz", regionId: "mexico-city", stage: "Journey", points: 101, credits: 67, contribution: "flourishing" },
  { id: "ex-noa", name: "Noa", regionId: "vancouver", stage: "Story", points: 58, credits: 36, contribution: "intelligence" },
  { id: "ex-kai", name: "Kai", regionId: "honolulu", stage: "Moment", points: 16, credits: 9, contribution: "planet" },
  { id: "ex-bia", name: "Bia", regionId: "sao-paulo", stage: "Journey", points: 144, credits: 93, contribution: "helping" },
  { id: "ex-sol", name: "Sol", regionId: "buenos-aires", stage: "Story", points: 73, credits: 45, contribution: "screen-hours" },
  { id: "ex-mati", name: "Mati", regionId: "santiago", stage: "Moment", points: 27, credits: 15, contribution: "admin" },
  { id: "ex-sisa", name: "Sisa", regionId: "cusco", stage: "Saga", points: 209, credits: 139, contribution: "flourishing" },
  { id: "ex-jarrah", name: "Jarrah", regionId: "sydney", stage: "Journey", points: 136, credits: 87, contribution: "planet" },
  { id: "ex-aroha", name: "Aroha", regionId: "auckland", stage: "Legacy", points: 438, credits: 291, contribution: "helping" },
  { id: "ex-sari", name: "Sari", regionId: "ubud", stage: "Story", points: 81, credits: 52, contribution: "flourishing" },
];

export function regionById(id: string): Region | undefined {
  return REGIONS.find((region) => region.id === id);
}

export function contributionById(id: string) {
  return CONTRIBUTIONS.find((item) => item.id === id);
}

export function isContributionId(value: string): value is ContributionId {
  return CONTRIBUTIONS.some((item) => item.id === value);
}

export function isRegionId(value: string): boolean {
  return REGIONS.some((region) => region.id === value);
}

export function cleanAvatarName(value: string): string | null {
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 24) return null;
  if (!/^[\p{L}][\p{L} '’-]*$/u.test(name)) return null;
  return name;
}
