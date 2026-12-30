// Plain rules for the shared scene file, with no drawing, so Unreal and the web can run the same checks. By Claude.
export type ScenePlace = { id: string; asset: string; x: number; z: number; y?: number; yaw: number; scale: number; solid: number };
export type SceneAnchor = { x: number; z: number; reach: number; faces: string; route: [number, number][] };
export type Scene = {
  version: string;
  assets: Record<string, string>;
  places: (ScenePlace & { signage?: { place: string; text: string; lines: string[] } })[];
  info: Record<string, [string, string]>;
  anchors: Record<string, SceneAnchor>;
  path: [number, number][];
  path_green: [number, number][];
};

export const WALKER_RADIUS = 0.35;

/** Points along a smooth line through the listed ones: the same centripetal Catmull-Rom curve that three.js draws. */
export function smoothLine(points: [number, number][], per = 40): [number, number][] {
  if (points.length < 3) return points;
  const at = (i: number): [number, number] => {
    if (i < 0) return [2 * points[0][0] - points[1][0], 2 * points[0][1] - points[1][1]];
    const n = points.length;
    if (i >= n) return [2 * points[n - 1][0] - points[n - 2][0], 2 * points[n - 1][1] - points[n - 2][1]];
    return points[i];
  };
  const out: [number, number][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const gap = (a: [number, number], b: [number, number]) => Math.max(1e-4, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1])));
    const [d0, d1, d2] = [gap(p[0], p[1]), gap(p[1], p[2]), gap(p[2], p[3])];
    for (let k = i ? 1 : 0; k <= per; k++) {
      const t = k / per;
      out.push([0, 1].map((c) => {
        const [a, b, e, f] = p.map((q) => q[c]);
        const m1 = ((b - a) / d0 - (e - a) / (d0 + d1) + (e - b) / d1) * d1;
        const m2 = ((e - b) / d1 - (f - b) / (d1 + d2) + (f - e) / d2) * d1;
        return b + m1 * t + (3 * (e - b) - 2 * m1 - m2) * t * t + (2 * (b - e) + m1 + m2) * t * t * t;
      }) as [number, number]);
    }
  }
  return out;
}

/** Solid places a walker would bump into on a line, and by how many metres. */
export function blocked(scene: Scene, line: [number, number][]): { id: string; by: number }[] {
  return scene.places.filter((place) => place.solid > 0).flatMap((place) => {
    const near = Math.min(...line.map(([x, z]) => Math.hypot(x - place.x, z - place.z)));
    const by = place.solid + WALKER_RADIUS - near;
    return by > 0 ? [{ id: place.id, by: Math.round(by * 1000) / 1000 }] : [];
  });
}

/** Everything wrong with a scene file, in plain words. An empty list means it is ready to load. */
export function sceneProblems(scene: Scene): string[] {
  const problems: string[] = [];
  const ids = scene.places.map((place) => place.id);
  if (!/^\d+\.\d+\.\d+$/.test(scene.version)) problems.push("The version is not three numbers.");
  for (const id of ids.filter((id, i) => ids.indexOf(id) !== i)) problems.push(`${id} is listed twice.`);
  for (const id of Object.keys(scene.info)) if (!ids.includes(id)) problems.push(`${id} has words but no place.`);
  for (const [name, line] of [["path", scene.path], ["path_green", scene.path_green]] as const) {
    for (const hit of blocked(scene, smoothLine(line))) problems.push(`${hit.id} stands ${hit.by} m into the walking line of ${name}.`);
  }
  for (const [id, anchor] of Object.entries(scene.anchors ?? {})) {
    if (!ids.includes(anchor.faces)) problems.push(`${id} faces a place that is not there.`);
    for (const hit of blocked(scene, anchor.route)) problems.push(`${hit.id} blocks the way to ${id}.`);
  }
  for (const place of scene.places) if (place.signage && !ids.includes(place.signage.place)) problems.push(`${place.id} names a sign that is not placed.`);
  return problems;
}
