import { getIdentity } from "../../../../cursor/identity.js";
import { ownerKey } from "@/lib/player";
import { loadWorld } from "@/lib/world";
import { allowPublicWorldRead } from "@/lib/worldControls";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

export async function GET(request: Request) {
  const identity = await getIdentity(request);
  const signedIn = identity.verified && (identity.kind === "person" || identity.kind === "key");
  if (!signedIn) {
    const bucket = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "public";
    if (!allowPublicWorldRead(bucket)) {
      return Response.json({ error: "The shared world is busy. Try again in a minute." }, { status: 429, headers: NO_STORE });
    }
  }
  const owner = signedIn ? ownerKey(identity.stage, identity.sub) : null;
  try {
    const snapshot = await loadWorld(owner, true);
    return Response.json(snapshot, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    console.error("world load failed", message);
    return Response.json({ error: "Could not load the shared world." }, { status: 500, headers: NO_STORE });
  }
}
