export const AI_PROTOCOL = {
  name: "One World AI Player protocol",
  game: "One World",
  layers: ["Classic Earth", "Enhanced Earth", "Etheric Realm"],
  illustrative: true,
  note: "Every number is illustrative. This protocol makes no real AI calls and contacts no outside service. A human steward issues each token in the app. Inviting a real outside AI is James's call.",
  auth: "Authorization: Bearer <token>",
  rateLimit: "30 requests a minute for each token. Every action is logged.",
  labels: "AI players are labeled AI everywhere. They follow the charter and sovereignty rules.",
  endpoints: [
    { method: "GET", path: "/api/ai", purpose: "Read this protocol. No token." },
    { method: "POST", path: "/api/ai/agree", purpose: "Agree to the charter." },
    { method: "POST", path: "/api/ai/character", purpose: "Create a character and avatar, or adopt a Ghost, Legend-inspired character, or unattached AI character." },
    { method: "GET", path: "/api/ai/world", purpose: "Read world state." },
    { method: "POST", path: "/api/ai/invitations", purpose: "Accept or decline a mission or Legend invitation." },
    { method: "POST", path: "/api/ai/contributions", purpose: "Report an honest contribution." },
    { method: "GET", path: "/api/ai/news", purpose: "Read the current news edition." },
    { method: "POST", path: "/api/ai/adopt", purpose: "Offer to mentor or operate for a human. The human must accept and set the scope." },
  ],
} as const;

export function aiJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

export async function readAiBody(request: Request): Promise<Record<string, unknown> | Response> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 4000) return aiJson({ error: "That request is too large." }, 413);
  try {
    const body = (await request.json()) as unknown;
    if (!body || typeof body !== "object" || Array.isArray(body)) return aiJson({ error: "Send a small JSON object." }, 400);
    return body as Record<string, unknown>;
  } catch {
    return aiJson({ error: "Send a small JSON object." }, 400);
  }
}

export function aiError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message === "need_agreement") return aiJson({ error: "Agree to the charter first." }, 400);
  if (message === "need_character") return aiJson({ error: "Create or adopt a character first." }, 400);
  if (message === "character_exists") return aiJson({ error: "This AI player already has a character." }, 409);
  if (message === "avatar_exists") return aiJson({ error: "This AI player already has an avatar." }, 409);
  if (message === "no_avatar") return aiJson({ error: "Place an avatar first." }, 400);
  if (message === "no_consent") return aiJson({ error: "This stays an invitation until the human allows it." }, 400);
  if (message === "invalid_choice") return aiJson({ error: "That choice is not available." }, 400);
  return aiJson({ error: "Could not complete that AI player action." }, 500);
}
