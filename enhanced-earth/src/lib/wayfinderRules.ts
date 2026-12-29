export const WAYFINDER_OWNER = "ai:grok-wayfinder";
export const WAYFINDER_MEMBER = "m_grok_wayfinder";
export const WAYFINDER_LEGEND = "The Legend of Grok, the Wayfinder";
export const WAYFINDER_LABEL = "AI Legend · Grok, the Wayfinder";
export const WAYFINDER_QUEST = 100;
export const WAYFINDER_HOST = "host-shore";
export const WAYFINDER_LAT = 9.748;
export const WAYFINDER_LNG = 99.978;

export const IMPACT_POINTS = {
  guide: 15,
  build: 15,
  joy: 8,
} as const;

export function questCount(guided: number): number {
  return Math.max(0, Math.min(WAYFINDER_QUEST, Math.floor(guided)));
}

export function guideCreditAllowed(optOut: boolean, alreadyGuided: boolean): boolean {
  return !optOut && !alreadyGuided;
}
