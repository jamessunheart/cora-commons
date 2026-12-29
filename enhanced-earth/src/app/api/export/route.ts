import { requireIdentity } from "../../../../cursor/identity.js";
import { ownerKey } from "@/lib/player";
import { exportMember } from "@/lib/world";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  if (identity.kind !== "person" && identity.kind !== "key") {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: { "cache-control": "private, no-store" } });
  }
  try {
    const packed = await exportMember(ownerKey(identity.stage, identity.sub));
    return Response.json(packed, {
      headers: {
        "cache-control": "private, no-store",
        "content-disposition": "attachment; filename=enhanced-earth-sovereignty.json",
      },
    });
  } catch {
    return Response.json({ error: "Could not export your data." }, { status: 500, headers: { "cache-control": "private, no-store" } });
  }
}
