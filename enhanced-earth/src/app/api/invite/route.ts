import { cleanBuildInvite } from "@/lib/buildInvite";
import { countBuildInviteJoins, createBuildInvite, joinBuildInvite, lookupBuildInvite } from "@/lib/buildInviteStore";
import { allOffers, makeOffer, myOffers, replyToOffer } from "@/lib/buildOffers";
import { assertGuestRate, clientIp, guestCookie, hashIp, resolvePlayer } from "@/lib/guest";
import { loadWorld } from "@/lib/world";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

function json(data: unknown, status = 200, cookie?: string) {
  const headers = new Headers(NO_STORE);
  if (cookie) headers.append("set-cookie", cookie);
  return Response.json(data, { status, headers });
}

function plainError(error: unknown, cookie?: string) {
  const message = error instanceof Error ? error.message : "";
  if (message === "guest_ip") return json({ error: "Too many new guests from this place just now. Try again later." }, 429, cookie);
  if (message === "joins_paused") return json({ error: "New joins are paused." }, 403, cookie);
  if (message === "state_rate") return json({ error: "Too many changes just now. Wait a minute and try again." }, 429, cookie);
  if (message === "need_agreement") return json({ error: "Agree to the charter before you offer something." }, 403, cookie);
  if (message === "offer_words") return json({ error: "Write a few words about what you bring." }, 400, cookie);
  if (message === "offer_full") return json({ error: "You already have offers waiting for an answer." }, 429, cookie);
  if (message === "need_world_control" || message === "world_control" || message === "not_owner") return json({ error: "Only the owner and Stewards can open the offers." }, 403, cookie);
  return null;
}

async function sessionOf(request: Request, createGuest: boolean) {
  try {
    return await resolvePlayer(request, createGuest);
  } catch (error) {
    const known = plainError(error);
    if (known) return known;
    throw error;
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const offers = url.searchParams.get("offers");
  if (offers === "mine" || offers === "all") {
    const session = await sessionOf(request, offers === "mine");
    if (session instanceof Response) return session;
    if (!session.owner) return json({ error: "Could not start this visit." }, 401);
    const cookie = session.clearCookie ? guestCookie("", true) : session.cookie;
    try {
      if (offers === "mine") return json({ offers: await myOffers(session.owner) }, 200, cookie);
      return json({ offers: await allOffers(session.owner, session.kind) }, 200, cookie);
    } catch (error) {
      const known = plainError(error, cookie);
      if (known) return known;
      return json({ error: "Could not read the offers." }, 500, cookie);
    }
  }
  const raw = url.searchParams.get("code");
  const code = cleanBuildInvite(raw) ?? (raw ? raw.trim().toLowerCase().slice(0, 40) : null);
  const view = await lookupBuildInvite(code);
  return Response.json(view, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const session = await sessionOf(request, true);
  if (session instanceof Response) return session;
  if (!session.owner) return json({ error: "Could not start this visit." }, 401);
  const cookie = session.clearCookie ? guestCookie("", true) : session.cookie;
  try {
    await assertGuestRate(session.owner, await hashIp(clientIp(request)));
  } catch (error) {
    const known = plainError(error, cookie);
    if (known) return known;
    return json({ error: "Could not save that just now." }, 500, cookie);
  }
  const body = (await request.json().catch(() => ({}))) as { action?: string; code?: string; gift?: unknown; words?: unknown; id?: unknown };
  try {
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
    if (body.action === "offer") {
      return json({ offers: await makeOffer(session.owner, body.gift, body.words) }, 200, cookie);
    }
    if (body.action === "reply") {
      return json({ offers: await replyToOffer(session.owner, session.kind, body.id, body.words) }, 200, cookie);
    }
  } catch (error) {
    const known = plainError(error, cookie);
    if (known) return known;
    return json({ error: "Could not save that just now." }, 500, cookie);
  }
  return json({ error: "Unknown invite action." }, 400, cookie);
}
