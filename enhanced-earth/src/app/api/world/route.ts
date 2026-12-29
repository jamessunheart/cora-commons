import { loadWorld } from "@/lib/world";
import { allowPublicWorldRead } from "@/lib/worldControls";
import { clientIp, guestCookie, resolvePlayer } from "@/lib/guest";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

export async function GET(request: Request) {
  const bucket = clientIp(request);
  const session = await resolvePlayer(request, false);
  if (!session.owner) {
    if (!allowPublicWorldRead(bucket)) {
      return Response.json({ error: "The shared world is busy. Try again in a minute." }, { status: 429, headers: NO_STORE });
    }
  }
  try {
    const walkIn = new URL(request.url).searchParams.get("host") ?? "";
    const snapshot = await loadWorld(session.owner, true, walkIn.slice(0, 40));
    const headers = new Headers(NO_STORE);
    if (session.clearCookie) headers.append("set-cookie", guestCookie("", true));
    else if (session.cookie) headers.append("set-cookie", session.cookie);
    return Response.json(snapshot, { headers });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    console.error("world load failed", message);
    return Response.json({ error: "Could not load the shared world." }, { status: 500, headers: NO_STORE });
  }
}
