import { loadRealQuests } from "@/lib/quests";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await loadRealQuests();
    return Response.json(snapshot, { headers: { "cache-control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Could not load real quests." }, { status: 500, headers: { "cache-control": "private, no-store" } });
  }
}
