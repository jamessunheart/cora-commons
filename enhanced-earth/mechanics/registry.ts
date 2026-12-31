import { mechanic as sharedScene } from "./shared-scene/index.ts";
import { mechanic as worldTree } from "./world-tree/index.ts";
import { mechanic as breathGate } from "./breath-gate/index.ts";
import { mechanic as builderRibbon } from "./builder-ribbon/index.ts";
import { mechanic as clarityMap } from "./clarity-map/index.ts";
import { mechanic as dormancy } from "./dormancy/index.ts";
import { mechanic as guildHandoff } from "./guild-handoff/index.ts";
import { mechanic as hallGlow } from "./hall-glow/index.ts";
import { mechanic as lanesWorkbooks } from "./lanes-workbooks/index.ts";
import { mechanic as lucidCrossing } from "./lucid-crossing/index.ts";
import { mechanic as openFirst } from "./open-first/index.ts";
import { mechanic as phoneCheck } from "./phone-check/index.ts";
import { mechanic as recoveryCharge } from "./recovery-charge/index.ts";
import { mechanic as sitDown } from "./sit-down/index.ts";
import { mechanic as livingPeople } from "./living-people/index.ts";
import { mechanic as songOfDay } from "./song-of-day/index.ts";
import { mechanic as sparkLedger } from "./spark-ledger/index.ts";
import { mechanic as tideLine } from "./tide-line/index.ts";
import { registerMechanic, type RegisteredMechanic } from "./plugin.ts";

const REGISTERED = [
  hallGlow,
  builderRibbon,
  lanesWorkbooks,
  guildHandoff,
  worldTree,
  sharedScene,
  clarityMap,
  songOfDay,
  dormancy,
  breathGate,
  recoveryCharge,
  phoneCheck,
  openFirst,
  lucidCrossing,
  sparkLedger,
  tideLine,
  sitDown,
  livingPeople,
].map((mechanic) => registerMechanic(mechanic));

export const MECHANICS: readonly RegisteredMechanic[] = REGISTERED;

export type MechanicFlag = (typeof MECHANICS)[number]["flag"];

export function mechanicByFlag(flag: string) {
  return MECHANICS.find((item) => item.flag === flag) ?? null;
}

export function isMechanicFlag(flag: string): flag is MechanicFlag {
  return MECHANICS.some((item) => item.flag === flag);
}

export function flagMap(rows: { flag: string; enabled: boolean }[]): Record<string, boolean> {
  const flags: Record<string, boolean> = {};
  for (const mechanic of MECHANICS) flags[mechanic.flag] = mechanic.defaultEnabled;
  for (const row of rows) {
    if (isMechanicFlag(row.flag)) flags[row.flag] = row.enabled;
  }
  return flags;
}
