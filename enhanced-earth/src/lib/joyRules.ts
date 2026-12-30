export const JOY_KINDS = ["music", "dance", "sunset", "build session", "meal", "ceremony", "play"] as const;
export type JoyKind = (typeof JOY_KINDS)[number];

export const JOY_FADE_HOURS = 4;
export const JOY_CELL_DEGREES = 0.01;
export const JOY_NOTE_MAX = 80;
export const JOY_PHOTO_MAX = 24000;
export const JOY_OPEN_LIMIT = 3;
export const EXAMPLE_JOY_MARK = "Example joy moment (illustrative, not a real gathering)";

export function isJoyKind(value: string): value is JoyKind {
  return (JOY_KINDS as readonly string[]).includes(value);
}

export function cleanJoyNote(value: string): string | null {
  const note = value.trim().replace(/\s+/g, " ");
  if (note.length < 2 || note.length > JOY_NOTE_MAX) return null;
  if (/@/.test(note) || /\d{7,}/.test(note)) return null;
  if (/https?:\/\//i.test(note) || /\bwww\./i.test(note)) return null;
  return note;
}

export function roundJoyCell(lat: number, lng: number): { lat: number; lng: number } {
  const roundedLat = Math.round(lat / JOY_CELL_DEGREES) * JOY_CELL_DEGREES;
  const roundedLng = Math.round(lng / JOY_CELL_DEGREES) * JOY_CELL_DEGREES;
  return {
    lat: Math.max(-90, Math.min(90, Number(roundedLat.toFixed(2)))),
    lng: Number((((roundedLng + 540) % 360) - 180).toFixed(2)),
  };
}

export function joyGlow(joins: number): number {
  return Math.min(1, 0.34 + Math.max(0, joins) * 0.16);
}

export function joyEnhancementLift(momentCount: number, joinCount: number): number {
  return Math.min(8, Math.max(0, momentCount) + Math.floor(Math.max(0, joinCount) / 2));
}

export function cleanJoyPhoto(value: string): string | null {
  if (!value) return null;
  if (value.length > JOY_PHOTO_MAX) return null;
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return null;
  return value;
}

export function joyKindLabel(kind: string): string {
  return kind;
}
