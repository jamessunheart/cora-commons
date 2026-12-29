import { claimWorld } from "@/lib/ownerClaim";
import { clientIp, guestCookie, resolvePlayer } from "@/lib/guest";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

export async function POST(request: Request) {
  let session: Awaited<ReturnType<typeof resolvePlayer>>;
  try {
    session = await resolvePlayer(request, true);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "guest_ip") {
      return Response.json({ error: "Too many new guests from this place just now. Try again later." }, { status: 429, headers: NO_STORE });
    }
    return Response.json({ error: "Could not start this visit." }, { status: 500, headers: NO_STORE });
  }
  if (!session.owner) {
    return Response.json({ error: "Could not start this visit." }, { status: 500, headers: NO_STORE });
  }
  let token = "";
  try {
    const body = (await request.json()) as { token?: unknown };
    token = typeof body.token === "string" ? body.token : "";
  } catch {
    return Response.json({ error: "That claim link is not valid." }, { status: 400, headers: NO_STORE });
  }
  try {
    await claimWorld(session.owner, token, clientIp(request));
    const headers = new Headers(NO_STORE);
    if (session.cookie) headers.append("set-cookie", session.cookie);
    return Response.json({ ok: true }, { headers });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const headers = new Headers(NO_STORE);
    if (session.cookie) headers.append("set-cookie", session.cookie);
    if (message === "claim_rate") return Response.json({ error: "Too many claim attempts. Try again later." }, { status: 429, headers });
    if (message === "claim_used") return Response.json({ error: "That claim link has already been used." }, { status: 409, headers });
    if (message === "claim_expired") return Response.json({ error: "That claim link has expired." }, { status: 410, headers });
    return Response.json({ error: "That claim link is not valid." }, { status: 400, headers });
  }
}
