import { requireAiPlayer } from "@/lib/aiPlayers";
import { aiError, aiJson } from "@/lib/aiProtocol";
import { loadWorld } from "@/lib/world";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const player = await requireAiPlayer(request, "world");
  if (player instanceof Response) return player;
  try {
    const world = await loadWorld(player.owner, true);
    return aiJson({
      illustrative: true,
      ai: true,
      label: "AI player",
      you: {
        agreedAt: world.agreedAt,
        legendName: world.legendName,
        characterName: world.characterName,
        avatar: world.avatar
          ? {
              name: world.avatar.name,
              regionName: world.avatar.regionName,
              points: world.avatar.points,
              credits: world.avatar.credits,
              ai: true,
            }
          : null,
      },
      members: world.members.map((member) => ({
        id: member.id,
        name: member.ai ? `AI · ${member.name}` : member.name,
        regionName: member.regionName,
        ai: Boolean(member.ai),
        example: member.example,
      })),
      aiPlayers: world.aiPlayers,
      ghosts: world.ghosts.filter((ghost) => !ghost.attached).map((ghost) => ({
        id: ghost.id,
        name: ghost.name,
        kind: ghost.kind,
        label: ghost.label,
        regionName: ghost.regionName,
      })),
      missions: world.missions,
      principleInvites: world.principleInvites,
      adoptions: world.adoptions,
      news: world.news,
    });
  } catch (error) {
    return aiError(error);
  }
}
