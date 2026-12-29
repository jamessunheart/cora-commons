import { isContributionId } from "@/lib/game";
import { requireAiPlayer } from "@/lib/aiPlayers";
import { aiError, aiJson, readAiBody } from "@/lib/aiProtocol";
import { cleanShortText } from "@/lib/simulation";
import { loadWorld, reportContribution } from "@/lib/world";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const player = await requireAiPlayer(request, "contributions");
  if (player instanceof Response) return player;
  const body = await readAiBody(request);
  if (body instanceof Response) return body;
  const contribution = typeof body.contribution === "string" ? body.contribution : "";
  const note = typeof body.note === "string" ? cleanShortText(body.note, 4, 140) : null;
  if (!isContributionId(contribution) || !note) {
    return aiJson({ error: "Report a listed contribution and a short honest note." }, 400);
  }
  try {
    await reportContribution(player.owner, contribution, note);
    const world = await loadWorld(player.owner, false);
    return aiJson({
      ok: true,
      ai: true,
      illustrative: true,
      points: world.avatar?.points ?? 0,
      credits: world.avatar?.credits ?? 0,
    });
  } catch (error) {
    return aiError(error);
  }
}
