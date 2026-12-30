import { randomUUID } from "node:crypto";
import { regionById } from "./game";
import { sql } from "./db";
import {
  cleanJoyNote,
  cleanJoyPhoto,
  EXAMPLE_JOY_MARK,
  isJoyKind,
  JOY_FADE_HOURS,
  JOY_OPEN_LIMIT,
  joyEnhancementLift,
  joyGlow,
  roundJoyCell,
} from "./joyRules";

export type JoyMomentView = {
  id: string;
  kind: string;
  note: string;
  photo: string | null;
  lat: number;
  lng: number;
  hostId: string | null;
  placeLabel: string;
  joins: number;
  glow: number;
  example: boolean;
  mark: string;
  mine: boolean;
  joinedByMe: boolean;
  fades: boolean;
};

type MomentRow = {
  id: string;
  owner_key: string | null;
  kind: string;
  note: string;
  photo: string | null;
  lat: number;
  lng: number;
  host_id: string | null;
  place_label: string;
  example: boolean;
  example_joins: number;
};

async function expireJoyMoments() {
  await sql(`delete from joy_moments where example = false and expires_at <= now()`);
}

export async function listJoyMoments(owner: string | null): Promise<JoyMomentView[]> {
  await expireJoyMoments();
  const rows = await sql<MomentRow>(
    `select id, owner_key, kind, note, photo, lat, lng, host_id, place_label, example, example_joins
     from joy_moments
     where example = true or expires_at > now()
     order by example asc, created_at desc
     limit 24`,
  );
  const views: JoyMomentView[] = [];
  for (const row of rows) {
    const counted = await sql<{ n: number | string }>(
      `select count(*)::int as n from joy_joins where moment_id = $1`,
      [row.id],
    );
    const mineJoin = owner
      ? await sql<{ owner_key: string }>(
          `select owner_key from joy_joins where moment_id = $1 and owner_key = $2`,
          [row.id, owner],
        )
      : [];
    const joins = Number(counted[0]?.n ?? 0) + (row.example ? Number(row.example_joins) : 0);
    views.push({
      id: row.id,
      kind: row.kind,
      note: row.note,
      photo: row.photo,
      lat: Number(row.lat),
      lng: Number(row.lng),
      hostId: row.host_id,
      placeLabel: row.place_label,
      joins,
      glow: joyGlow(joins),
      example: row.example,
      mark: row.example ? EXAMPLE_JOY_MARK : "Shared joy moment",
      mine: Boolean(owner && row.owner_key === owner),
      joinedByMe: mineJoin.length > 0,
      fades: !row.example,
    });
  }
  return views;
}

export async function joyLiftFor(moments: JoyMomentView[]): Promise<number> {
  const joins = moments.reduce((sum, moment) => sum + moment.joins, 0);
  return joyEnhancementLift(moments.length, joins);
}

export async function shareJoyMoment(
  owner: string,
  input: { kind: string; note: string; photo: string; hostId: string },
) {
  const kind = input.kind;
  const note = cleanJoyNote(input.note);
  const photo = input.photo ? cleanJoyPhoto(input.photo) : null;
  if (!isJoyKind(kind) || !note) throw new Error("invalid_choice");
  if (input.photo && !photo) throw new Error("invalid_choice");

  const player = await sql<{
    agreed_at: string | Date | null;
    avatar_name: string | null;
    host_id: string | null;
    spawn_lat: number | null;
    spawn_lng: number | null;
    region_id: string | null;
  }>(
    `select agreed_at, avatar_name, host_id, spawn_lat, spawn_lng, region_id from player_state where owner_key = $1`,
    [owner],
  );
  const row = player[0];
  if (!row?.agreed_at) throw new Error("need_agreement");
  if (!row.avatar_name) throw new Error("no_avatar");

  const open = await sql<{ n: number | string }>(
    `select count(*)::int as n from joy_moments
     where owner_key = $1 and example = false and expires_at > now()`,
    [owner],
  );
  if (Number(open[0]?.n ?? 0) >= JOY_OPEN_LIMIT) throw new Error("too_many");

  let lat: number;
  let lng: number;
  let hostId: string | null = null;
  let placeLabel = "Approximate area";

  if (input.hostId) {
    const joined = await sql<{ host_id: string }>(
      `select host_id from host_joins where host_id = $1 and owner_key = $2`,
      [input.hostId, owner],
    );
    const host = await sql<{ id: string; name: string; lat: number; lng: number; status: string }>(
      `select id, name, lat, lng, status from host_locations where id = $1`,
      [input.hostId],
    );
    if (!joined[0] || !host[0] || host[0].status !== "active") throw new Error("invalid_choice");
    lat = Number(host[0].lat);
    lng = Number(host[0].lng);
    hostId = host[0].id;
    placeLabel = host[0].name;
  } else {
    const region = row.region_id ? regionById(row.region_id) : null;
    const sourceLat = row.spawn_lat == null ? Number(region?.lat ?? NaN) : Number(row.spawn_lat);
    const sourceLng = row.spawn_lng == null ? Number(region?.lng ?? NaN) : Number(row.spawn_lng);
    if (!Number.isFinite(sourceLat) || !Number.isFinite(sourceLng)) throw new Error("invalid_choice");
    const cell = roundJoyCell(sourceLat, sourceLng);
    lat = cell.lat;
    lng = cell.lng;
    placeLabel = "Approximate area, about 1 km";
  }

  const momentId = randomUUID();
  await sql(
    `insert into joy_moments (
       id, owner_key, kind, note, photo, lat, lng, host_id, place_label, example, example_joins, expires_at
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, 0, now() + ($10 || ' hours')::interval)`,
    [momentId, owner, kind, note, photo, lat, lng, hostId, placeLabel, String(JOY_FADE_HOURS)],
  );
  const { noteWayfinderJoy } = await import("./wayfinder");
  await noteWayfinderJoy(momentId, hostId);
}

export async function joinJoyMoment(owner: string, momentId: string) {
  const player = await sql<{ avatar_name: string | null }>(
    `select avatar_name from player_state where owner_key = $1`,
    [owner],
  );
  if (!player[0]?.avatar_name) throw new Error("no_avatar");
  await expireJoyMoments();
  const moment = await sql<{ id: string; owner_key: string | null }>(
    `select id, owner_key from joy_moments where id = $1 and (example = true or expires_at > now())`,
    [momentId],
  );
  if (!moment[0]) throw new Error("invalid_choice");
  if (moment[0].owner_key === owner) throw new Error("invalid_choice");
  await sql(
    `insert into joy_joins (moment_id, owner_key) values ($1, $2)
     on conflict (moment_id, owner_key) do nothing`,
    [momentId, owner],
  );
}

export async function deleteJoyMoment(owner: string, momentId: string) {
  const deleted = await sql<{ id: string }>(
    `delete from joy_moments where id = $1 and owner_key = $2 and example = false returning id`,
    [momentId, owner],
  );
  if (!deleted[0]) throw new Error("invalid_choice");
}

export async function clearJoyFor(owner: string) {
  await sql(`delete from joy_joins where owner_key = $1`, [owner]);
  await sql(`delete from joy_moments where owner_key = $1`, [owner]);
}
