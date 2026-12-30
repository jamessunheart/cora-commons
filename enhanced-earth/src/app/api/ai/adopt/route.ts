import { requireAiPlayer } from "@/lib/aiPlayers";
import { aiError, aiJson, readAiBody } from "@/lib/aiProtocol";
import { endAdoption, offerAdoption } from "@/lib/adoption";
import { loadWorld } from "@/lib/world";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const player = await requireAiPlayer(request, "adopt");
  if (player instanceof Response) return player;
  const body = await readAiBody(request);
  if (body instanceof Response) return body;
  try {
    if (body.action === "end") {
      const adoptionId = typeof body.adoptionId === "string" ? body.adoptionId : "";
      if (!adoptionId) return aiJson({ error: "Choose an adoption to end." }, 400);
      await endAdoption(player.owner, adoptionId, false);
    } else {
      const humanMemberId = typeof body.humanMemberId === "string" ? body.humanMemberId : "";
      const role = typeof body.role === "string" ? body.role : "";
      const scope = typeof body.scope === "string" ? body.scope : "";
      if (!humanMemberId || !role || !scope) {
        return aiJson({ error: "Offer to mentor or operate, and name the human and a proposed scope." }, 400);
      }
      await offerAdoption(player.owner, humanMemberId, role, scope);
    }
    const world = await loadWorld(player.owner, false);
    return aiJson({
      ok: true,
      ai: true,
      note: "The human must accept and set the scope. A human can always override.",
      adoptions: world.adoptions.filter((item) => item.mine),
    });
  } catch (error) {
    return aiError(error);
  }
}
