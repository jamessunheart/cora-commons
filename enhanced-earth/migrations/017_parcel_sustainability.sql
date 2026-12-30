alter table parcels add column energy integer not null default 70;
alter table parcels add column water integer not null default 70;
alter table parcels add column materials integer not null default 70;
alter table parcels add column nature integer not null default 70;

create table if not exists parcel_builds (
  id text primary key,
  parcel_id text not null references parcels(id),
  name text not null,
  energy integer not null,
  water integer not null,
  materials integer not null,
  nature integer not null,
  sustainable boolean not null,
  example boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists parcel_proposals (
  id text primary key,
  parcel_id text not null references parcels(id),
  name text not null,
  energy integer not null,
  water integer not null,
  materials integer not null,
  nature integer not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

update parcels set energy = 72, water = 78, materials = 70, nature = 80 where id = 'parcel-farm';
update parcels set energy = 80, water = 76, materials = 74, nature = 88 where id = 'parcel-forest';
update parcels set energy = 68, water = 64, materials = 70, nature = 62 where id = 'parcel-building';
update parcels set energy = 66, water = 70, materials = 68, nature = 72 where id = 'parcel-property';

insert into parcel_builds (id, parcel_id, name, energy, water, materials, nature, sustainable, example)
values
  ('build-farm', 'parcel-farm', 'Regenerative beds', 78, 82, 74, 86, true, true),
  ('build-forest', 'parcel-forest', 'Restored canopy walk', 80, 76, 72, 90, true, true),
  ('build-building', 'parcel-building', 'Daylight hall', 84, 70, 76, 68, true, true),
  ('build-property', 'parcel-property', 'Rain garden court', 74, 86, 70, 82, true, true)
on conflict (id) do nothing;

insert into parcel_proposals (id, parcel_id, name, energy, water, materials, nature, status)
values
  ('proposal-farm', 'parcel-farm', 'Solar drying yard', 82, 74, 76, 80, 'open'),
  ('proposal-forest', 'parcel-forest', 'Moss water garden', 76, 88, 70, 92, 'open'),
  ('proposal-building', 'parcel-building', 'Shared workshop loft', 80, 72, 78, 66, 'open'),
  ('proposal-property', 'parcel-property', 'Courtyard cistern', 70, 88, 72, 78, 'open')
on conflict (id) do nothing;
