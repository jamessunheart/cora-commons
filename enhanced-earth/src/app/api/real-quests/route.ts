import { clientIp } from "@/lib/guest";
import { allowPublicGithubRead } from "@/lib/publicGithubRate";
import { loadRealQuests } from "@/lib/quests";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

export async function GET(request: Request) {
  if (!allowPublicGithubRead(`quests:${clientIp(request)}`)) {
    return Response.json({ error: "Real quests are resting. Try again in a minute." }, { status: 429, headers: NO_STORE });
  }
  try {
    const snapshot = await loadRealQuests();
    return Response.json(snapshot, { headers: NO_STORE });
  } catch {
    return Response.json({ error: "Could not load real quests." }, { status: 500, headers: NO_STORE });
  }
}
