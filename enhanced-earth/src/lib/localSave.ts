const KEY = "enhanced-earth-local-save";

export type LocalSave = {
  avatarName: string;
  regionId: string;
  contribution: string;
  levelId: string;
  points: number;
  playForMe: boolean;
  agreedAt: string | null;
  savedAt: string;
};

export function readLocalSave(): LocalSave | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalSave>;
    if (typeof parsed.avatarName !== "string" || typeof parsed.regionId !== "string") return null;
    return {
      avatarName: parsed.avatarName,
      regionId: parsed.regionId,
      contribution: typeof parsed.contribution === "string" ? parsed.contribution : "helping",
      levelId: typeof parsed.levelId === "string" ? parsed.levelId : "explorer",
      points: typeof parsed.points === "number" ? parsed.points : 0,
      playForMe: parsed.playForMe === true,
      agreedAt: typeof parsed.agreedAt === "string" ? parsed.agreedAt : null,
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function writeLocalSave(save: Omit<LocalSave, "savedAt">) {
  const record: LocalSave = { ...save, savedAt: new Date().toISOString() };
  window.localStorage.setItem(KEY, JSON.stringify(record));
  return record;
}
