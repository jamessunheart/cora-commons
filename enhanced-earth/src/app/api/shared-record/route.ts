import { resolvePlayer } from "@/lib/guest";
import { canControlWorld } from "@/lib/worldControls";
import { sql } from "@/lib/db";
import {
  SharedRecordWriteError,
  hasSharedRecordGrant,
  readFullSharedRecord,
  readPublicSharedRecord,
  sharedRecordTokenOk,
  writeSharedRecord,
} from "@/lib/sharedRecordMirror";
import { mayReadFullRecord } from "@/lib/sharedRecordRules";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

async function membershipLevel(owner: string): Promise<string | null> {
  const rows = await sql<{ membership_level: string }>(
    `select membership_level from player_state where owner_key = $1`,
    [owner],
  );
  return rows[0]?.membership_level ?? null;
}

export async function GET(request: Request) {
  const full = new URL(request.url).searchParams.get("full") === "1";
  if (!full) {
    return Response.json({ rows: await readPublicSharedRecord() }, { headers: NO_STORE });
  }
  const session = await resolvePlayer(request, false);
  if (!session.owner) {
    return Response.json({ error: "A full Shared Record read needs a signed-in owner, steward, or granted builder." }, { status: 401, headers: NO_STORE });
  }
  const allowed = mayReadFullRecord({
    signedIn: session.kind === "person" || session.kind === "key",
    isOwner: await canControlWorld(session.owner),
    membershipLevel: await membershipLevel(session.owner),
    hasFullReadGrant: await hasSharedRecordGrant(session.owner),
  });
  if (!allowed) {
    return Response.json({ error: "Private Shared Record events need the owner, a steward, or an explicit builder grant." }, { status: 403, headers: NO_STORE });
  }
  return Response.json({ rows: await readFullSharedRecord() }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  if (!process.env.SHARED_RECORD_TOKEN?.trim()) {
    return Response.json({ error: "The Shared Record mirror is not open for writes." }, { status: 503, headers: NO_STORE });
  }
  if (!sharedRecordTokenOk(request.headers.get("authorization"))) {
    return Response.json({ error: "That write needs the owner token." }, { status: 403, headers: NO_STORE });
  }
  const body = (await request.json().catch(() => ({}))) as { rows?: unknown };
  try {
    return Response.json(await writeSharedRecord(body.rows), { headers: NO_STORE });
  } catch (error) {
    const code = error instanceof SharedRecordWriteError ? error.code : "record_rows";
    const status = code === "duplicate" || code === "replay" ? 409 : 400;
    const message = error instanceof Error ? error.message : "Could not save the Shared Record rows.";
    return Response.json({ error: message }, { status, headers: NO_STORE });
  }
}
