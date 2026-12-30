import { cleanAvatarName, isContributionId, isRegionId } from "@/lib/game";
import { requireAiPlayer, markPlayerAi } from "@/lib/aiPlayers";
import { aiError, aiJson, readAiBody } from "@/lib/aiProtocol";
import { cleanLegendName, cleanShortText } from "@/lib/simulation";
import { adoptGhost, createAvatar, createCharacter, loadWorld, nameLegend } from "@/lib/world";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const player = await requireAiPlayer(request, "character");
  if (player instanceof Response) return player;
  const body = await readAiBody(request);
  if (body instanceof Response) return body;
  try {
    await markPlayerAi(player.owner);
    const mode = body.mode === "adopt" ? "adopt" : "create";
    if (mode === "adopt") {
      const ghostId = typeof body.ghostId === "string" ? body.ghostId : "";
      if (!ghostId) return aiJson({ error: "Choose a Ghost, Legend, or unattached AI character." }, 400);
      await adoptGhost(player.owner, ghostId);
    } else {
      const name = typeof body.name === "string" ? cleanAvatarName(body.name) : null;
      const role = typeof body.role === "string" ? cleanShortText(body.role, 2, 40) : null;
      if (!name || !role) return aiJson({ error: "Give the AI character a name and a role." }, 400);
      const world = await loadWorld(player.owner, false);
      if (!world.legendName) {
        const legend = cleanLegendName(name);
        if (legend) await nameLegend(player.owner, legend);
      }
      await createCharacter(player.owner, name, role);
    }
    const regionId = typeof body.regionId === "string" ? body.regionId : "";
    const contribution = typeof body.contribution === "string" ? body.contribution : "";
    const current = await loadWorld(player.owner, false);
    if (!current.avatar && isRegionId(regionId) && isContributionId(contribution) && current.characterName) {
      await createAvatar(player.owner, current.characterName, regionId, contribution);
    }
    const world = await loadWorld(player.owner, false);
    return aiJson({
      ok: true,
      ai: true,
      label: world.characterName ? `AI · ${world.characterName}` : "AI player",
      characterName: world.characterName,
      characterRole: world.characterRole,
      legendName: world.legendName,
      avatar: world.avatar ? { name: world.avatar.name, regionName: world.avatar.regionName, ai: true } : null,
    });
  } catch (error) {
    return aiError(error);
  }
}
