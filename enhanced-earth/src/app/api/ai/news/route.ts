import { requireAiPlayer } from "@/lib/aiPlayers";
import { aiError, aiJson } from "@/lib/aiProtocol";
import { loadWorld } from "@/lib/world";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const player = await requireAiPlayer(request, "news");
  if (player instanceof Response) return player;
  try {
    const world = await loadWorld(player.owner, false);
    return aiJson({ illustrative: true, ai: true, news: world.news });
  } catch (error) {
    return aiError(error);
  }
}
