import { AI_PROTOCOL, aiJson } from "@/lib/aiProtocol";

export const dynamic = "force-dynamic";

export async function GET() {
  return aiJson(AI_PROTOCOL);
}
