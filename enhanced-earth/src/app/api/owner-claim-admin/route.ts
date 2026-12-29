import { retrievalClaimUrl } from "@/lib/ownerClaim";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

export async function GET(request: Request) {
  const retrieval = request.headers.get("x-owner-claim-retrieval") ?? "";
  const claimUrl = await retrievalClaimUrl(request, retrieval);
  if (!claimUrl) return new Response(null, { status: 404, headers: NO_STORE });
  return Response.json({ claimUrl }, { headers: NO_STORE });
}
