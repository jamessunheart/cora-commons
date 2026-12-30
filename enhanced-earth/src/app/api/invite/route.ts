import { cleanBuildInvite } from "@/lib/buildInvite";
import { countBuildInviteJoins, createBuildInvite, joinBuildInvite, lookupBuildInvite } from "@/lib/buildInviteStore";
import { guestCookie, resolvePlayer } from "@/lib/guest";
import { loadWorld } from "@/lib/world";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

function json(data: unknown, status = 200, cookie?: string) {
  const headers = new Headers(NO_STORE);
  if (cookie) headers.append("set-cookie", cookie);
  return Response.json(data, { status, headers });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = url.searchParams.get("code");
  const code = cleanBuildInvite(raw) ?? (raw ? raw.trim().toLowerCase().slice(0, 40) : null);
  const view = await lookupBuildInvite(code);
  return Response.json(view, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const session = await resolvePlayer(request, true);
  if (!session.owner) return json({ error: "Could not start this visit." }, 401);
  const cookie = session.clearCookie ? guestCookie("", true) : session.cookie;
  const body = (await request.json().catch(() => ({}))) as { action?: string; code?: string };
  if (body.action === "create") {
    const world = await loadWorld(session.owner, false);
    const display = world.legendName || world.avatar?.name || "A builder";
    const created = await createBuildInvite(session.owner, display);
    const joins = await countBuildInviteJoins(session.owner);
    return json({ ...created, joins }, 200, cookie);
  }
  if (body.action === "join") {
    const receipt = await joinBuildInvite(session.owner, typeof body.code === "string" ? body.code : "");
    if (!receipt) return json({ error: "That invite is not open." }, 404, cookie);
    return json({ receipt }, 200, cookie);
  }
  return json({ error: "Unknown invite action." }, 400, cookie);
}
