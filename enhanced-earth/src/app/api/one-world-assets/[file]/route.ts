import { readFile } from "node:fs/promises";
import path from "node:path";
import { resolvePlayer } from "@/lib/guest";
import { canControlWorld } from "@/lib/worldControls";
import { isPrivateAssetFile } from "@/lib/sceneAssets";
import { privateSceneAssetsDir } from "@/lib/sceneAssets.server";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

export async function GET(request: Request, context: { params: Promise<{ file: string }> }) {
  const dir = privateSceneAssetsDir();
  if (!dir) {
    return Response.json({ error: "Private scene pieces are not configured." }, { status: 404, headers: NO_STORE });
  }
  const session = await resolvePlayer(request, false);
  const signedIn = session.kind === "person" || session.kind === "key";
  if (!session.owner || !signedIn || !(await canControlWorld(session.owner))) {
    return Response.json({ error: "Private scene pieces need the owner or a steward." }, { status: 403, headers: NO_STORE });
  }
  const { file } = await context.params;
  if (!isPrivateAssetFile(file)) {
    return Response.json({ error: "That scene piece is not available." }, { status: 404, headers: NO_STORE });
  }
  const root = path.resolve(dir);
  const target = path.resolve(root, file);
  if (target !== path.join(root, file) || !target.startsWith(root + path.sep)) {
    return Response.json({ error: "That scene piece is not available." }, { status: 404, headers: NO_STORE });
  }
  try {
    const body = await readFile(target);
    return new Response(body, {
      headers: {
        ...NO_STORE,
        "content-type": "model/gltf-binary",
      },
    });
  } catch {
    return Response.json({ error: "That scene piece is not available." }, { status: 404, headers: NO_STORE });
  }
}
