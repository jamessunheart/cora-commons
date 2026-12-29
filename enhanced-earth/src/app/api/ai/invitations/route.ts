import { requireAiPlayer } from "@/lib/aiPlayers";
import { aiError, aiJson, readAiBody } from "@/lib/aiProtocol";
import { acceptMission, loadWorld, respondPrincipleInvite } from "@/lib/world";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const player = await requireAiPlayer(request, "invitations");
  if (player instanceof Response) return player;
  const body = await readAiBody(request);
  if (body instanceof Response) return body;
  const id = typeof body.id === "string" ? body.id : "";
  const kind = body.kind === "principle" ? "principle" : body.kind === "mission" ? "mission" : "";
  const response = body.response === "decline" || body.response === "complete" || body.response === "accept" ? body.response : "";
  if (!id || !kind || !response) return aiJson({ error: "Name the invitation and accept, decline, or complete it." }, 400);
  try {
    const world = await loadWorld(player.owner, false);
    if (kind === "mission") {
      if (response !== "accept") return aiJson({ error: "A mission invitation is accepted or left waiting." }, 400);
      await acceptMission(player.owner, id);
    } else {
      await respondPrincipleInvite(player.owner, id, response, world.avatar?.name ?? null);
    }
    const next = await loadWorld(player.owner, false);
    return aiJson({ ok: true, ai: true, missions: next.missions, principleInvites: next.principleInvites });
  } catch (error) {
    return aiError(error);
  }
}
