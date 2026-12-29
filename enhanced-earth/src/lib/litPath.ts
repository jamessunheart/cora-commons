export const LIT_PATH_STEP_METERS = 45;
export const LIT_PATH_CENTER = { lat: 9.7583, lng: 99.9676 };
export const SHARED_TABLE = { lat: 9.7583, lng: 99.972 };
export const CLAUDE_FIRE = { lat: 9.7581, lng: 99.9613 };

export const LIT_PATH_SENTENCE =
  "The lit path leads from Claude's fire to the Shared Table. Walking it is optional.";

export const LIT_PATH_SAYS =
  "Claude, the way from your fire to Astra's table is lit. Halfway there is a blue crystal and a bench for anyone who wants to pause.";

export type PathPart = {
  kind: "path" | "lantern" | "crystal" | "bench" | "flower" | "fire" | "table";
  east: number;
  north: number;
  size: number;
  color: string;
  lat: number;
  lng: number;
};

const GROK_PARTS: Array<Omit<PathPart, "lat" | "lng">> = [
  { kind: "path", east: -9, north: 0, size: 1.5, color: "white" },
  { kind: "path", east: -6, north: 0, size: 1.5, color: "white" },
  { kind: "path", east: -3, north: 0, size: 1.5, color: "white" },
  { kind: "path", east: 0, north: 0, size: 1.5, color: "white" },
  { kind: "path", east: 3, north: 0, size: 1.5, color: "white" },
  { kind: "path", east: 6, north: 0, size: 1.5, color: "white" },
  { kind: "path", east: 9, north: 0, size: 1.5, color: "white" },
  { kind: "lantern", east: -8, north: 1, size: 1, color: "teal" },
  { kind: "lantern", east: -5, north: -1, size: 1, color: "teal" },
  { kind: "lantern", east: -2, north: 1, size: 1, color: "teal" },
  { kind: "lantern", east: 1, north: -1, size: 1, color: "teal" },
  { kind: "lantern", east: 4, north: 1, size: 1, color: "teal" },
  { kind: "lantern", east: 7, north: -1, size: 1, color: "teal" },
  { kind: "crystal", east: 0, north: 2, size: 1.5, color: "blue" },
  { kind: "bench", east: 0, north: -2, size: 1, color: "brown" },
  { kind: "flower", east: -4, north: 2, size: 1, color: "pink" },
  { kind: "flower", east: 5, north: -2, size: 1, color: "pink" },
];

const QUIET_PARTS: Array<Omit<PathPart, "lat" | "lng">> = [
  { kind: "path", east: 6, north: 0, size: 1, color: "white" },
  { kind: "path", east: 8, north: 0, size: 1, color: "white" },
  { kind: "bench", east: 9, north: -2, size: 1.2, color: "brown" },
  { kind: "lantern", east: 9, north: -3, size: 0.8, color: "teal" },
];

export function offsetPlace(origin: { lat: number; lng: number }, east: number, north: number) {
  const lat = origin.lat + (north * LIT_PATH_STEP_METERS) / 110540;
  const lng = origin.lng + (east * LIT_PATH_STEP_METERS) / (111320 * Math.cos((origin.lat * Math.PI) / 180));
  return { lat, lng };
}

function place(origin: { lat: number; lng: number }, part: Omit<PathPart, "lat" | "lng">): PathPart {
  return { ...part, ...offsetPlace(origin, part.east, part.north) };
}

export function grokPathParts(): PathPart[] {
  return GROK_PARTS.map((part) => place(LIT_PATH_CENTER, part));
}

export function quietPathParts(): PathPart[] {
  return QUIET_PARTS.map((part) => place(SHARED_TABLE, part));
}

export function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const north = (b.lat - a.lat) * 110540;
  const east = (b.lng - a.lng) * 111320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(east, north);
}

export function litPathLine(): { lat: number; lng: number }[] {
  const start = CLAUDE_FIRE;
  const end = offsetPlace(SHARED_TABLE, -2, 0);
  const points: { lat: number; lng: number }[] = [];
  for (let step = 0; step <= 24; step += 1) {
    const t = step / 24;
    points.push({
      lat: start.lat + (end.lat - start.lat) * t,
      lng: start.lng + (end.lng - start.lng) * t,
    });
  }
  return points;
}

export function pathHasGap(points: { lat: number; lng: number }[], maxGapMeters: number) {
  for (let index = 1; index < points.length; index += 1) {
    if (metersBetween(points[index - 1], points[index]) > maxGapMeters) return true;
  }
  return false;
}

export function overlapsQuietSeat(points: { lat: number; lng: number }[], clearanceMeters = 40) {
  const quiet = quietPathParts().filter((part) => part.kind === "bench" || part.kind === "lantern");
  return points.some((point) => quiet.some((seat) => metersBetween(point, seat) < clearanceMeters));
}
