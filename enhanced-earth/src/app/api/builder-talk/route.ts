import { hideBuilderTalk, loadBuildersLive, postBuilderTalk } from "@/lib/buildersLive";
import { resolvePlayer } from "@/lib/guest";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

export async function POST(request: Request) {
  const session = await resolvePlayer(request, false);
  if (!session.owner) return Response.json({ error: "Sign in with Grok Bot to talk to a builder." }, { status: 401, headers: NO_STORE });
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Write a short message." }, { status: 400, headers: NO_STORE });
  }
  try {
    if (body.action === "hide") {
      const messageId = typeof body.messageId === "string" ? body.messageId : "";
      if (!messageId) return Response.json({ error: "Choose a message to hide." }, { status: 400, headers: NO_STORE });
      await hideBuilderTalk(session.owner, session.kind, messageId);
    } else {
      const builderId = typeof body.builderId === "string" ? body.builderId : "";
      const text = typeof body.body === "string" ? body.body : "";
      if (!builderId) return Response.json({ error: "Choose a builder." }, { status: 400, headers: NO_STORE });
      await postBuilderTalk(session.owner, session.kind, builderId, text);
    }
    return Response.json(await loadBuildersLive(session.owner), { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "need_sign_in") return Response.json({ error: "Sign in with Grok Bot to talk to a builder." }, { status: 403, headers: NO_STORE });
    if (message === "talk_rate") return Response.json({ error: "Wait a little before sending another message." }, { status: 429, headers: NO_STORE });
    if (message === "need_world_control") return Response.json({ error: "Only the app owner and Stewards can hide a message." }, { status: 403, headers: NO_STORE });
    return Response.json({ error: "Could not save that message." }, { status: 400, headers: NO_STORE });
  }
}
