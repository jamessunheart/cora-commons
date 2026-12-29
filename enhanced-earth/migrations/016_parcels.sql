create table if not exists parcels (
  id text primary key,
  name text not null,
  lat double precision not null,
  lng double precision not null,
  asset_kind text not null,
  asset_label text not null,
  steward_name text not null,
  steward_points integer not null default 0,
  enhancement integer not null default 10,
  total_shares integer not null default 100,
  last_tended_at timestamptz,
  example boolean not null default true
);

create table if not exists parcel_shares (
  parcel_id text not null references parcels(id),
  owner_key text not null,
  shares integer not null default 0,
  support_received integer not null default 0,
  primary key (parcel_id, owner_key)
);

create table if not exists parcel_updates (
  id bigserial primary key,
  parcel_id text not null references parcels(id),
  summary text not null,
  created_at timestamptz not null default now()
);

insert into parcels (id, name, lat, lng, asset_kind, asset_label, steward_name, example)
values
  ('parcel-farm', 'Placeholder farm', 18.95, 99.12, 'farm', 'placeholder / not a real offer', 'AI · Furrow', true),
  ('parcel-forest', 'Placeholder forest', -8.22, 115.02, 'forest', 'placeholder / not a real offer', 'AI · Grove', true),
  ('parcel-building', 'Placeholder building', 38.86, -9.02, 'building', 'placeholder / not a real offer', 'AI · Keystone', true),
  ('parcel-property', 'Placeholder property', -1.12, 36.68, 'property', 'placeholder / not a real offer', 'AI · Hearth', true)
on conflict (id) do nothing;
