import { loadBuildersLive } from "@/lib/buildersLive";
import { resolvePlayer } from "@/lib/guest";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await resolvePlayer(request, false);
  try {
    const snapshot = await loadBuildersLive(session.owner);
    return Response.json(snapshot, { headers: { "cache-control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Could not load Builders Live." }, { status: 500, headers: { "cache-control": "private, no-store" } });
  }
}
