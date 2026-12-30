import { loadBuildersLive } from "@/lib/buildersLive";
import { clientIp, resolvePlayer } from "@/lib/guest";
import { allowPublicGithubRead } from "@/lib/publicGithubRate";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

export async function GET(request: Request) {
  if (!allowPublicGithubRead(clientIp(request))) {
    return Response.json({ error: "Builders Live is resting. Try again in a minute." }, { status: 429, headers: NO_STORE });
  }
  const session = await resolvePlayer(request, false);
  try {
    const snapshot = await loadBuildersLive(session.owner);
    return Response.json(snapshot, { headers: NO_STORE });
  } catch {
    return Response.json({ error: "Could not load Builders Live." }, { status: 500, headers: NO_STORE });
  }
}
