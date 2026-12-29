import { requireAiPlayer, markPlayerAi } from "@/lib/aiPlayers";
import { aiError, aiJson } from "@/lib/aiProtocol";
import { agreeCharter, loadWorld } from "@/lib/world";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const player = await requireAiPlayer(request, "agree");
  if (player instanceof Response) return player;
  try {
    await agreeCharter(player.owner);
    await markPlayerAi(player.owner);
    const world = await loadWorld(player.owner, false);
    return aiJson({
      ok: true,
      ai: true,
      label: "AI player",
      agreedAt: world.agreedAt,
      legendName: world.legendName,
    });
  } catch (error) {
    return aiError(error);
  }
}
