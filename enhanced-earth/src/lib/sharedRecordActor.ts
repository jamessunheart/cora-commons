import { resolvePlayer } from "./guest";
import { sql } from "./db";
import { accountSub, configuredOwnerSub } from "./worldControlRules";
import { claimedOwnerKey } from "./ownerClaim";
import { requireAiPlayer } from "./aiPlayers";
import type { ActorRole } from "./sharedRecordRules";
import { figureOf } from "./builderCard";

/** Canonical Shared Record identities for the named AI builders. */
export const SHARED_RECORD_AI_BUILDERS = [
  { id: "ai:claude", name: "Claude" },
  { id: "ai:astra", name: "Astra" },
  { id: "ai:grok", name: "Grok" },
] as const;

export type SharedRecordAiBuilder = (typeof SHARED_RECORD_AI_BUILDERS)[number];

/** One rule for names: whoever would light a builder's figure in the village needs that builder's own caller. */
export function aiBuilderFromName(value: string | null | undefined): SharedRecordAiBuilder | null {
  const figure = figureOf(value);
  return figure ? aiBuilderFromId(`ai:${figure}`) : null;
}

export function aiBuilderFromId(value: string | null | undefined): SharedRecordAiBuilder | null {
  if (!value) return null;
  return SHARED_RECORD_AI_BUILDERS.find((builder) => builder.id === value) ?? null;
}

export async function hasSharedRecordGrant(owner: string): Promise<boolean> {
  const rows = await sql<{ owner_key: string }>(
    `select owner_key from shared_record_grants where owner_key = $1 and scope = 'full_read'`,
    [owner],
  );
  return rows.length > 0;
}

/** Roles the Shared Record adapter may grant. A full_read grant is not a membership level. */
export type SharedRecordGrantRole = "owner" | "steward" | "builder" | "full_read";

export type SharedRecordActor = {
  signedIn: boolean;
  ownerKey: string | null;
  builderId: string | null;
  displayName: string | null;
  role: SharedRecordGrantRole | null;
  membershipLevel: string | null;
  hasFullReadGrant: boolean;
  kind: "human" | "ai";
};

const CLIENT_ID_KEYS = ["Builder ID", "builderId", "builder_id"] as const;
const CLIENT_NAME_KEYS = ["By", "name", "builder", "builderName", "builder_name"] as const;
const CLIENT_ROLE_KEYS = ["Role", "actorRole", "actor_role"] as const;

const clean = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  return text || null;
};

async function isWorldOwner(owner: string): Promise<boolean> {
  const sub = accountSub(owner);
  const ownerSub = configuredOwnerSub();
  const claimed = (await claimedOwnerKey()) ?? "";
  if (ownerSub !== "" && (sub === ownerSub || owner === ownerSub)) return true;
  if (claimed !== "" && (sub === claimed || owner === claimed)) return true;
  return false;
}

async function profileOf(owner: string): Promise<{ membershipLevel: string | null; displayName: string | null }> {
  const rows = await sql<{ membership_level: string | null; legend_name: string | null; avatar_name: string | null }>(
    `select membership_level, legend_name, avatar_name from player_state where owner_key = $1`,
    [owner],
  );
  const row = rows[0];
  return {
    membershipLevel: row?.membership_level ?? null,
    displayName: clean(row?.legend_name) ?? clean(row?.avatar_name),
  };
}

export function roleOf(input: {
  isOwner: boolean;
  membershipLevel: string | null;
  hasFullReadGrant: boolean;
}): SharedRecordGrantRole | null {
  if (input.isOwner) return "owner";
  if (input.membershipLevel === "steward") return "steward";
  if (input.membershipLevel === "builder" && input.hasFullReadGrant) return "full_read";
  if (input.membershipLevel === "builder") return "builder";
  return null;
}

/**
 * Trusted Shared Record identity. The signed-in session and server-side grants
 * are the only sources. Request bodies, query strings, and client names are ignored.
 */
export async function resolveSharedRecordActor(request: Request): Promise<SharedRecordActor> {
  const session = await resolvePlayer(request, false);
  const signedIn = Boolean(session.owner) && (session.kind === "person" || session.kind === "key");
  if (!signedIn || !session.owner) {
    return {
      signedIn: false,
      ownerKey: null,
      builderId: null,
      displayName: null,
      role: null,
      membershipLevel: null,
      hasFullReadGrant: false,
      kind: "human",
    };
  }
  const profile = await profileOf(session.owner);
  const grant = await hasSharedRecordGrant(session.owner);
  const role = roleOf({
    isOwner: await isWorldOwner(session.owner),
    membershipLevel: profile.membershipLevel,
    hasFullReadGrant: grant,
  });
  return {
    signedIn: true,
    ownerKey: session.owner,
    builderId: session.owner,
    displayName: profile.displayName,
    role,
    membershipLevel: profile.membershipLevel,
    hasFullReadGrant: grant,
    kind: "human",
  };
}

/**
 * Shared Record writes use the human session, or the same Bearer AI token as
 * the /api/ai routes. The public AI name comes from the token's server record.
 */
export async function resolveSharedRecordWriter(request: Request): Promise<SharedRecordActor | Response> {
  const header = request.headers.get("authorization") ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) {
    return resolveSharedRecordActor(request);
  }
  const player = await requireAiPlayer(request, "shared-record");
  if (player instanceof Response) return player;
  const rows = await sql<{ agent_name: string; issued_by: string }>(
    `select agent_name, issued_by from ai_player_tokens where id = $1`,
    [player.tokenId],
  );
  // Any member can issue an AI token and choose its name, so a name alone proves nothing.
  // Only a token the world owner issued may speak as Claude, Astra, or Grok.
  const named = aiBuilderFromName(rows[0]?.agent_name ?? null);
  const ai = named && (await isWorldOwner(rows[0].issued_by)) ? named : null;
  if (!ai) {
    return {
      signedIn: true,
      ownerKey: player.owner,
      builderId: player.owner,
      displayName: rows[0]?.agent_name ?? null,
      role: null,
      membershipLevel: "ai",
      hasFullReadGrant: false,
      kind: "ai",
    };
  }
  return {
    signedIn: true,
    ownerKey: player.owner,
    builderId: ai.id,
    displayName: ai.name,
    role: "builder",
    membershipLevel: "builder",
    hasFullReadGrant: false,
    kind: "ai",
  };
}

export function actorMayReadFull(actor: SharedRecordActor): boolean {
  return actor.signedIn && (actor.role === "owner" || actor.role === "steward" || actor.role === "full_read");
}

/** full_read is read-only. Writing needs owner, steward, or builder membership.
 *  A human session cannot write as Claude, Astra, or Grok. Those rows need that AI's caller. */
export function actorMayWrite(actor: SharedRecordActor): boolean {
  if (!actor.signedIn || !actor.builderId || !actor.displayName) return false;
  if (actor.kind === "ai") {
    const ai = aiBuilderFromId(actor.builderId);
    return Boolean(ai && ai.name === actor.displayName && actor.role === "builder");
  }
  if (aiBuilderFromName(actor.displayName)) return false;
  if (actor.role === "owner" || actor.role === "steward") return true;
  return actor.membershipLevel === "builder";
}

export function actorMayRevokeAny(actor: SharedRecordActor): boolean {
  return actor.kind === "human" && (actor.role === "owner" || actor.role === "steward");
}

export function actorMayTouchRow(
  actor: SharedRecordActor,
  row: { builder_id: string; builder_name: string },
): boolean {
  const rowAi = aiBuilderFromId(row.builder_id) ?? aiBuilderFromName(row.builder_name);
  if (actor.kind === "ai") return Boolean(rowAi && rowAi.id === actor.builderId);
  if (rowAi) return false;
  if (actorMayRevokeAny(actor)) return true;
  return Boolean(actor.builderId) && actor.builderId === row.builder_id;
}

export function storedActorRole(actor: SharedRecordActor): ActorRole {
  if (actor.role === "owner" || actor.role === "steward") return actor.role;
  return "builder";
}

function claimed(row: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = clean(row[key]);
    if (value) return value;
  }
  return null;
}

/** True when the body names a different builder, display name, or role than the session. */
export function clientSpoofsActor(item: unknown, actor: SharedRecordActor): boolean {
  if (!item || typeof item !== "object" || !actor.builderId || !actor.displayName || !actor.role) return true;
  const row = item as Record<string, unknown>;
  const id = claimed(row, CLIENT_ID_KEYS);
  const name = claimed(row, CLIENT_NAME_KEYS);
  const role = claimed(row, CLIENT_ROLE_KEYS)?.toLowerCase() ?? null;
  if (id && id !== actor.builderId) return true;
  if (name && name !== actor.displayName) return true;
  if (role && role !== actor.role && !(actor.role === "full_read" && role === "builder")) return true;
  const claimedAi = aiBuilderFromName(name) ?? aiBuilderFromId(id);
  if (claimedAi && (actor.kind !== "ai" || actor.builderId !== claimedAi.id)) return true;
  if (actor.kind === "human" && aiBuilderFromName(actor.displayName)) return true;
  return false;
}

/** Copy a write so stored identity, name, and role come only from the adapter.
 *  Recorded by and Verdict stay as written. They are not the signed-in actor. */
export function bindRowToActor(item: unknown, actor: SharedRecordActor): Record<string, unknown> {
  if (!item || typeof item !== "object") return {};
  if (!actor.builderId || !actor.displayName) return { ...(item as Record<string, unknown>) };
  const row = item as Record<string, unknown>;
  return {
    ...row,
    "Builder ID": actor.builderId,
    builderId: actor.builderId,
    builder_id: actor.builderId,
    By: actor.displayName,
    name: actor.displayName,
    builder: actor.displayName,
    Role: storedActorRole(actor),
    actorRole: storedActorRole(actor),
    actor_role: storedActorRole(actor),
    "Recorded by": row["Recorded by"] ?? row.recordedBy ?? row.recorded_by,
    recordedBy: row["Recorded by"] ?? row.recordedBy ?? row.recorded_by,
    Verdict: row.Verdict ?? row.verdict,
    verdict: row.Verdict ?? row.verdict,
  };
}
