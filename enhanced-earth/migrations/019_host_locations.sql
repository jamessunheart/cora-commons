alter table player_state add column if not exists host_id text;
alter table player_state add column if not exists spawn_lat double precision;
alter table player_state add column if not exists spawn_lng double precision;
alter table player_state add column if not exists partner_host boolean not null default false;

create table if not exists host_locations (
  id text primary key,
  name text not null,
  kind text not null,
  region_id text not null,
  region_label text not null,
  lat double precision not null,
  lng double precision not null,
  join_code text unique,
  status text not null default 'proposed',
  example boolean not null default false,
  proposed_by text,
  bonus_points integer not null default 0,
  shared_build boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists host_joins (
  host_id text not null references host_locations(id),
  owner_key text not null,
  joined_at timestamptz not null default now(),
  primary key (host_id, owner_key)
);

insert into host_locations (
  id, name, kind, region_id, region_label, lat, lng, join_code, status, example
) values
  (
    'host-shore',
    'Example host · Koh Phangan shore',
    'beach',
    'koh-phangan',
    'Koh Phangan, Thailand',
    9.748,
    99.978,
    'shorekpg',
    'active',
    true
  ),
  (
    'host-table',
    'Example host · Lisbon table',
    'cafe',
    'lisbon',
    'Lisbon, Portugal',
    38.722,
    -9.139,
    'lisbontable',
    'active',
    true
  ),
  (
    'host-retreat',
    'Example host · Bali retreat',
    'retreat',
    'bali',
    'Bali, Indonesia',
    -8.410,
    115.189,
    'baliretreat',
    'active',
    true
  )
on conflict (id) do nothing;
