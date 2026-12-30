import { readSharedRecord, sharedRecordTokenOk, writeSharedRecord } from "@/lib/sharedRecordMirror";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

export async function GET() {
  return Response.json({ rows: await readSharedRecord() }, { headers: NO_STORE });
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
    return Response.json({ rows: await writeSharedRecord(body.rows) }, { headers: NO_STORE });
  } catch {
    return Response.json({ error: "Could not save the Shared Record rows." }, { status: 400, headers: NO_STORE });
  }
}
