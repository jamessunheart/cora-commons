import {
  SharedRecordWriteError,
  readFullSharedRecord,
  readPublicSharedRecord,
  writeSharedRecord,
} from "@/lib/sharedRecordMirror";
import {
  actorMayReadFull,
  actorMayWrite,
  resolveSharedRecordActor,
  resolveSharedRecordWriter,
} from "@/lib/sharedRecordActor";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

export async function GET(request: Request) {
  const actor = await resolveSharedRecordActor(request);
  const full = new URL(request.url).searchParams.get("full") === "1";
  if (!full) {
    return Response.json({ rows: await readPublicSharedRecord() }, { headers: NO_STORE });
  }
  if (!actor.signedIn) {
    return Response.json({ error: "A full Shared Record read needs a signed-in owner, steward, or granted builder." }, { status: 401, headers: NO_STORE });
  }
  if (!actorMayReadFull(actor)) {
    return Response.json({ error: "Private Shared Record events need the owner, a steward, or an explicit builder grant." }, { status: 403, headers: NO_STORE });
  }
  return Response.json({ rows: await readFullSharedRecord() }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const resolved = await resolveSharedRecordWriter(request);
  if (resolved instanceof Response) return resolved;
  const actor = resolved;
  if (!actor.signedIn) {
    return Response.json({ error: "A Shared Record write needs a signed-in session or that AI builder's caller token." }, { status: 401, headers: NO_STORE });
  }
  if (!actorMayWrite(actor)) {
    return Response.json({ error: "A Shared Record write needs a builder, steward, owner, or that AI builder's own caller." }, { status: 403, headers: NO_STORE });
  }
  const body = (await request.json().catch(() => ({}))) as { rows?: unknown };
  try {
    return Response.json(await writeSharedRecord(body.rows, actor), { headers: NO_STORE });
  } catch (error) {
    const code = error instanceof SharedRecordWriteError ? error.code : "record_rows";
    const status = code === "duplicate" || code === "replay" ? 409 : (code === "event" && error instanceof Error && (error.message.includes("cannot take") || error.message.includes("AI builder"))) || code === "review" || code === "credit" || code === "revoke" ? 403 : 400;
    const message = error instanceof Error ? error.message : "Could not save the Shared Record rows.";
    return Response.json({ error: message }, { status, headers: NO_STORE });
  }
}
