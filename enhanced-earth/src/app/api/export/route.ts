import { exportMember } from "@/lib/world";
import { guestCookie, resolvePlayer } from "@/lib/guest";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await resolvePlayer(request, false);
  if (!session.owner) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: { "cache-control": "private, no-store" } });
  }
  try {
    const packed = await exportMember(session.owner);
    const headers = new Headers({
      "cache-control": "private, no-store",
      "content-disposition": "attachment; filename=enhanced-earth-sovereignty.json",
    });
    if (session.clearCookie) headers.append("set-cookie", guestCookie("", true));
    else if (session.cookie) headers.append("set-cookie", session.cookie);
    return Response.json(packed, { headers });
  } catch {
    return Response.json({ error: "Could not export your data." }, { status: 500, headers: { "cache-control": "private, no-store" } });
  }
}
