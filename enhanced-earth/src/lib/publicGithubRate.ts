import { publicGithubReadAllowed } from "./buildersLiveRules";

const hits = new Map<string, { start: number; count: number }>();

export function allowPublicGithubRead(bucket: string, now = Date.now()): boolean {
  const current = hits.get(bucket);
  if (!current || now - current.start >= 60_000) {
    hits.set(bucket, { start: now, count: 1 });
    return true;
  }
  if (!publicGithubReadAllowed(current.count)) return false;
  current.count += 1;
  return true;
}
