import { retrievalClaimUrl, sealedClaimPayload } from "@/lib/ownerClaim";
import { clientIp } from "@/lib/guest";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

export async function GET(request: Request) {
  const retrieval = request.headers.get("x-owner-claim-retrieval") ?? "";
  try {
    if (retrieval) {
      const claimUrl = await retrievalClaimUrl(request, retrieval, clientIp(request));
      if (!claimUrl) return new Response(null, { status: 404, headers: NO_STORE });
      return Response.json({ claimUrl }, { headers: NO_STORE });
    }
    const sealed = await sealedClaimPayload(request, clientIp(request));
    if (!sealed) return new Response(null, { status: 404, headers: NO_STORE });
    return Response.json({ sealed }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "claim_retrieval_rate") {
      return Response.json({ error: "Too many claim lookups. Try again later." }, { status: 429, headers: NO_STORE });
    }
    return new Response(null, { status: 404, headers: NO_STORE });
  }
}
