export type MechanicManifest = {
  id: string;
  flag: string;
  title: string;
  summary: string;
  defaultEnabled: false;
  pointsOnly: true;
  network: false;
  eval: false;
};

export type RegisteredMechanic = MechanicManifest & {
  sandbox: true;
};

const FLAG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function sandboxAllows(manifest: {
  id?: string;
  flag?: string;
  title?: string;
  summary?: string;
  defaultEnabled?: boolean;
  pointsOnly?: boolean;
  network?: boolean;
  eval?: boolean;
}): boolean {
  return (
    typeof manifest.id === "string"
    && FLAG.test(manifest.id)
    && manifest.flag === manifest.id
    && typeof manifest.title === "string"
    && manifest.title.trim().length > 0
    && typeof manifest.summary === "string"
    && manifest.summary.trim().length > 0
    && manifest.defaultEnabled === false
    && manifest.pointsOnly === true
    && manifest.network === false
    && manifest.eval === false
  );
}

export function registerMechanic(input: {
  id: string;
  flag: string;
  title: string;
  summary: string;
  defaultEnabled: boolean;
}): RegisteredMechanic {
  const manifest: MechanicManifest = {
    id: input.id,
    flag: input.flag,
    title: input.title,
    summary: input.summary,
    defaultEnabled: false,
    pointsOnly: true,
    network: false,
    eval: false,
  };
  if (input.defaultEnabled !== false || !sandboxAllows(manifest)) {
    throw new Error("mechanic_sandbox");
  }
  return { ...manifest, sandbox: true };
}

export function runHarness(mechanic: RegisteredMechanic, flags: Record<string, boolean>) {
  if (!sandboxAllows(mechanic) || mechanic.sandbox !== true) throw new Error("mechanic_sandbox");
  return {
    id: mechanic.id,
    flag: mechanic.flag,
    enabled: flags[mechanic.flag] === true,
    pointsOnly: mechanic.pointsOnly,
    sandbox: mechanic.sandbox,
  };
}
