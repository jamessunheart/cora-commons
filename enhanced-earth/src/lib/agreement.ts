const STORAGE_KEY = "enhanced-earth-charter-agreement";

export type LocalAgreement = {
  agreed: true;
  agreedAt: string;
  avatarName: string | null;
};

export function readAgreement(): LocalAgreement | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalAgreement>;
    if (parsed.agreed !== true || typeof parsed.agreedAt !== "string") return null;
    return {
      agreed: true,
      agreedAt: parsed.agreedAt,
      avatarName: typeof parsed.avatarName === "string" ? parsed.avatarName : null,
    };
  } catch {
    return null;
  }
}

export function saveAgreement(avatarName: string | null = null): LocalAgreement {
  const record: LocalAgreement = {
    agreed: true,
    agreedAt: new Date().toISOString(),
    avatarName,
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  return record;
}

export function rememberAvatarName(avatarName: string): LocalAgreement | null {
  const current = readAgreement();
  if (!current) return null;
  const next = { ...current, avatarName };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}
