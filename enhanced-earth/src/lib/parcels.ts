import { sql } from "./db";
import {
  canHoldShares,
  isSustainable,
  nextEnhancement,
  parcelMeterDelta,
  parcelSustainability,
  PARCEL_ASSET_MARK,
  PARCEL_BUILD_POINTS,
  PARCEL_TEND_EARN,
  PARCEL_TEND_MS,
  PARCEL_TEND_UPKEEP,
  PARCEL_UNSUSTAINABLE_UPKEEP,
  shareCost,
  splitSurplusByShares,
  stewardshipSurplus,
  sustainabilityScore,
  sustainableProposal,
  unsustainableBuild,
  type SustainabilityParts,
} from "./parcelRules";

export type ParcelBuildView = {
  id: string;
  name: string;
  energy: number;
  water: number;
  materials: number;
  nature: number;
  sustainability: number;
  sustainable: boolean;
  example: boolean;
};

export type ParcelView = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  assetKind: string;
  assetLabel: string;
  stewardName: string;
  enhancement: number;
  energy: number;
  water: number;
  materials: number;
  nature: number;
  sustainability: number;
  sustainable: boolean;
  totalShares: number;
  heldShares: number;
  myShares: number;
  example: boolean;
  builds: ParcelBuildView[];
  proposal: ({ id: string; name: string; sustainability: number } & SustainabilityParts) | null;
};

function partsOf(row: SustainabilityParts): SustainabilityParts {
  return {
    energy: Number(row.energy),
    water: Number(row.water),
    materials: Number(row.materials),
    nature: Number(row.nature),
  };
}

async function seedParcels() {
  const existing = await sql<{ id: string }>(`select id from parcels limit 1`);
  if (existing[0]) return;
  await sql(
    `insert into parcels (id, name, lat, lng, asset_kind, asset_label, steward_name, example) values
     ('parcel-farm', 'Placeholder farm', 18.95, 99.12, 'farm', $1, 'AI · Furrow', true),
     ('parcel-forest', 'Placeholder forest', -8.22, 115.02, 'forest', $1, 'AI · Grove', true),
     ('parcel-building', 'Placeholder building', 38.86, -9.02, 'building', $1, 'AI · Keystone', true),
     ('parcel-property', 'Placeholder property', -1.12, 36.68, 'property', $1, 'AI · Hearth', true)
     on conflict (id) do nothing`,
    [PARCEL_ASSET_MARK],
  );
}

async function buildsFor(parcelId: string): Promise<ParcelBuildView[]> {
  const rows = await sql<ParcelBuildView & SustainabilityParts>(
    `select id, name, energy, water, materials, nature, sustainable, example from parcel_builds where parcel_id = $1 order by created_at, id`,
    [parcelId],
  );
  return rows.map((row) => {
    const parts = partsOf(row);
    return {
      id: row.id,
      name: row.name,
      ...parts,
      sustainability: sustainabilityScore(parts),
      sustainable: row.sustainable,
      example: row.example,
    };
  });
}

async function openProposal(parcelId: string) {
  const rows = await sql<{ id: string; name: string } & SustainabilityParts>(
    `select id, name, energy, water, materials, nature from parcel_proposals where parcel_id = $1 and status = 'open' order by created_at desc limit 1`,
    [parcelId],
  );
  const row = rows[0];
  if (!row) return null;
  const parts = partsOf(row);
  return { id: row.id, name: row.name, ...parts, sustainability: sustainabilityScore(parts) };
}

async function refreshParcelScore(parcelId: string) {
  const land = await sql<SustainabilityParts>(`select energy, water, materials, nature from parcels where id = $1`, [parcelId]);
  if (!land[0]) return 0;
  const builds = await buildsFor(parcelId);
  return parcelSustainability(partsOf(land[0]), builds);
}

export async function tendParcelsIfDue() {
  await seedParcels();
  const parcels = await sql<{
    id: string;
    name: string;
    asset_kind: string;
    steward_name: string;
    steward_points: number;
    enhancement: number;
    energy: number;
    water: number;
    materials: number;
    nature: number;
    last_tended_at: string | Date | null;
  }>(`select id, name, asset_kind, steward_name, steward_points, enhancement, energy, water, materials, nature, last_tended_at from parcels`);
  for (const parcel of parcels) {
    const last = parcel.last_tended_at ? new Date(parcel.last_tended_at).getTime() : 0;
    if (last && Date.now() - last < PARCEL_TEND_MS) continue;
    await tendParcel(parcel);
  }
}

async function tendParcel(parcel: {
  id: string;
  name: string;
  asset_kind: string;
  steward_name: string;
  steward_points: number;
  enhancement: number;
  energy: number;
  water: number;
  materials: number;
  nature: number;
}) {
  const holders = await sql<{ owner_key: string; shares: number }>(
    `select owner_key, shares from parcel_shares where parcel_id = $1 and shares > 0 order by shares desc, owner_key asc`,
    [parcel.id],
  );
  const surplus = stewardshipSurplus();
  const parts = splitSurplusByShares(surplus, holders.map((holder) => holder.shares));
  let sent = 0;
  for (let index = 0; index < holders.length; index++) {
    const points = parts[index] ?? 0;
    if (points <= 0) continue;
    await sql(`update player_state set points = points + $2, updated_at = now() where owner_key = $1`, [
      holders[index].owner_key,
      points,
    ]);
    await sql(
      `update parcel_shares set support_received = support_received + $3 where parcel_id = $1 and owner_key = $2`,
      [parcel.id, holders[index].owner_key, points],
    );
    sent += points;
  }
  if (surplus > sent) {
    await sql(`update world_fund set points = points + $1, updated_at = now() where id = 'world'`, [surplus - sent]);
  }
  await sql(`update world_fund set points = points + $1, updated_at = now() where id = 'world'`, [PARCEL_TEND_UPKEEP]);

  const builds = await buildsFor(parcel.id);
  const score = parcelSustainability(partsOf(parcel), builds);
  const stewardPoints = parcel.steward_points + PARCEL_TEND_EARN - PARCEL_TEND_UPKEEP - sent;
  await sql(
    `update parcels
     set steward_points = $2, last_tended_at = now()
     where id = $1`,
    [parcel.id, stewardPoints],
  );

  let proposal = await openProposal(parcel.id);
  if (!proposal) {
    const next = sustainableProposal(parcel.asset_kind);
    const id = `proposal-${parcel.id}-${Date.now()}`;
    await sql(
      `insert into parcel_proposals (id, parcel_id, name, energy, water, materials, nature, status)
       values ($1, $2, $3, $4, $5, $6, $7, 'open')`,
      [id, parcel.id, next.name, next.energy, next.water, next.materials, next.nature],
    );
    proposal = { id, ...next, sustainability: sustainabilityScore(next) };
  }

  const supportLine = sent > 0
    ? ` Stewardship surplus sent ${sent} illustrative points through Support Flow.`
    : " Stewardship surplus went to the World Fund.";
  await sql(
    `insert into parcel_updates (parcel_id, summary) values ($1, $2)`,
    [
      parcel.id,
      `${parcel.steward_name} tended ${parcel.name}. Sustainability ${score}. Enhancement ${parcel.enhancement}. ${parcel.steward_name} proposes a sustainable build: ${proposal.name}.${supportLine} ${PARCEL_ASSET_MARK}.`,
    ],
  );
}

export async function listParcels(owner: string | null): Promise<ParcelView[]> {
  await seedParcels();
  const rows = await sql<{
    id: string;
    name: string;
    lat: number;
    lng: number;
    asset_kind: string;
    asset_label: string;
    steward_name: string;
    enhancement: number;
    energy: number;
    water: number;
    materials: number;
    nature: number;
    total_shares: number;
    example: boolean;
    held_shares: string;
    my_shares: number | null;
  }>(
    `select p.id, p.name, p.lat, p.lng, p.asset_kind, p.asset_label, p.steward_name, p.enhancement,
            p.energy, p.water, p.materials, p.nature, p.total_shares, p.example,
            coalesce(sum(s.shares), 0)::text as held_shares,
            max(case when s.owner_key = $1 then s.shares else 0 end) as my_shares
     from parcels p
     left join parcel_shares s on s.parcel_id = p.id
     group by p.id
     order by p.name`,
    [owner ?? ""],
  );
  const views: ParcelView[] = [];
  for (const row of rows) {
    const builds = await buildsFor(row.id);
    const land = partsOf(row);
    const sustainability = parcelSustainability(land, builds);
    views.push({
      id: row.id,
      name: row.name,
      lat: Number(row.lat),
      lng: Number(row.lng),
      assetKind: row.asset_kind,
      assetLabel: row.asset_label,
      stewardName: row.steward_name,
      enhancement: row.enhancement,
      ...land,
      sustainability,
      sustainable: sustainability >= 60,
      totalShares: row.total_shares,
      heldShares: Number(row.held_shares),
      myShares: Number(row.my_shares ?? 0),
      example: row.example,
      builds,
      proposal: await openProposal(row.id),
    });
  }
  return views;
}

export async function parcelNarration(): Promise<string[]> {
  const rows = await sql<{ summary: string }>(
    `select summary from parcel_updates order by created_at desc limit 3`,
  );
  return rows.map((row) => row.summary);
}

export async function parcelSupportFor(owner: string | null): Promise<number> {
  if (!owner) return 0;
  const rows = await sql<{ n: string }>(
    `select coalesce(sum(support_received), 0)::text as n from parcel_shares where owner_key = $1`,
    [owner],
  );
  return Number(rows[0]?.n ?? 0);
}

export async function parcelMeter(): Promise<{ earn: number; upkeep: number }> {
  const rows = await sql<{ sustainable: boolean }>(`select sustainable from parcel_builds`);
  return parcelMeterDelta(rows);
}

async function requireBuilder(owner: string) {
  const player = await sql<{ agreed_at: string | Date | null; avatar_name: string | null; points: number }>(
    `select agreed_at, avatar_name, points from player_state where owner_key = $1`,
    [owner],
  );
  if (!player[0]?.agreed_at) throw new Error("need_agreement");
  if (!player[0].avatar_name) throw new Error("no_avatar");
  return player[0];
}

async function chargePoints(owner: string, cost: number) {
  const paid = await sql<{ points: number }>(
    `update player_state set points = points - $2, updated_at = now() where owner_key = $1 and points >= $2 returning points`,
    [owner, cost],
  );
  if (!paid[0]) throw new Error("not_enough_points");
}

export async function holdParcelShares(owner: string, parcelId: string, shares: number) {
  const player = await requireBuilder(owner);
  const parcel = await sql<{ id: string; total_shares: number }>(
    `select id, total_shares from parcels where id = $1`,
    [parcelId],
  );
  if (!parcel[0]) throw new Error("invalid_choice");
  const mine = await sql<{ shares: number }>(
    `select shares from parcel_shares where parcel_id = $1 and owner_key = $2`,
    [parcelId, owner],
  );
  const takenRows = await sql<{ n: string }>(
    `select coalesce(sum(shares), 0)::text as n from parcel_shares where parcel_id = $1`,
    [parcelId],
  );
  const held = mine[0]?.shares ?? 0;
  const taken = Number(takenRows[0]?.n ?? 0);
  if (!canHoldShares({ shares, held, taken, points: player.points })) {
    if (player.points < shareCost(shares)) throw new Error("not_enough_points");
    throw new Error("invalid_choice");
  }
  const cost = shareCost(shares);
  await chargePoints(owner, cost);
  try {
    await sql(
      `insert into parcel_shares (parcel_id, owner_key, shares) values ($1, $2, $3)
       on conflict (parcel_id, owner_key) do update set shares = parcel_shares.shares + excluded.shares`,
      [parcelId, owner, shares],
    );
  } catch (error) {
    await sql(`update player_state set points = points + $2, updated_at = now() where owner_key = $1`, [owner, cost]);
    throw error;
  }
}

export async function acceptSustainableBuild(owner: string, parcelId: string) {
  const player = await requireBuilder(owner);
  if (player.points < PARCEL_BUILD_POINTS) throw new Error("not_enough_points");
  const parcel = await sql<{ id: string; name: string; steward_name: string; enhancement: number }>(
    `select id, name, steward_name, enhancement from parcels where id = $1`,
    [parcelId],
  );
  if (!parcel[0]) throw new Error("invalid_choice");
  const proposal = await openProposal(parcelId);
  if (!proposal || !isSustainable(proposal)) throw new Error("invalid_choice");
  await chargePoints(owner, PARCEL_BUILD_POINTS);
  const buildId = `build-${parcelId}-${Date.now()}`;
  try {
    await sql(
      `insert into parcel_builds (id, parcel_id, name, energy, water, materials, nature, sustainable, example)
       values ($1, $2, $3, $4, $5, $6, $7, true, false)`,
      [buildId, parcelId, proposal.name, proposal.energy, proposal.water, proposal.materials, proposal.nature],
    );
    await sql(`update parcel_proposals set status = 'accepted' where id = $1`, [proposal.id]);
    const enhancement = nextEnhancement(parcel[0].enhancement, true);
    await sql(`update parcels set enhancement = $2 where id = $1`, [parcelId, enhancement]);
    const score = await refreshParcelScore(parcelId);
    if (owner === "ai:grok-wayfinder") {
      const { noteWayfinderBuild } = await import("./wayfinder");
      await noteWayfinderBuild(buildId, proposal.name, score);
    }
    await sql(
      `insert into parcel_updates (parcel_id, summary) values ($1, $2)`,
      [
        parcelId,
        `${parcel[0].steward_name} completed the sustainable build ${proposal.name} on ${parcel[0].name}. Sustainability ${score}. Enhancement ${enhancement}. ${PARCEL_ASSET_MARK}.`,
      ],
    );
  } catch (error) {
    await sql(`update player_state set points = points + $2, updated_at = now() where owner_key = $1`, [owner, PARCEL_BUILD_POINTS]);
    throw error;
  }
}

export async function placeUnsustainableBuild(owner: string, parcelId: string) {
  const player = await requireBuilder(owner);
  const cost = PARCEL_BUILD_POINTS + PARCEL_UNSUSTAINABLE_UPKEEP;
  if (player.points < cost) throw new Error("not_enough_points");
  const parcel = await sql<{ id: string; name: string; steward_name: string }>(
    `select id, name, steward_name from parcels where id = $1`,
    [parcelId],
  );
  if (!parcel[0]) throw new Error("invalid_choice");
  const build = unsustainableBuild();
  await chargePoints(owner, cost);
  try {
    await sql(`update world_fund set points = points + $1, updated_at = now() where id = 'world'`, [PARCEL_UNSUSTAINABLE_UPKEEP]);
    await sql(
      `insert into parcel_builds (id, parcel_id, name, energy, water, materials, nature, sustainable, example)
       values ($1, $2, $3, $4, $5, $6, $7, false, false)`,
      [`build-${parcelId}-drain-${Date.now()}`, parcelId, build.name, build.energy, build.water, build.materials, build.nature],
    );
    const score = await refreshParcelScore(parcelId);
    await sql(
      `insert into parcel_updates (parcel_id, summary) values ($1, $2)`,
      [
        parcelId,
        `${build.name} was placed on ${parcel[0].name}. Sustainability ${score}. Enhancement stays put. Upkeep drained ${PARCEL_UNSUSTAINABLE_UPKEEP} illustrative points. ${PARCEL_ASSET_MARK}.`,
      ],
    );
  } catch (error) {
    await sql(`update player_state set points = points + $2, updated_at = now() where owner_key = $1`, [owner, cost]);
    throw error;
  }
}
