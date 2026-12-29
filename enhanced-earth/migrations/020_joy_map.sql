create table if not exists joy_moments (
  id text primary key,
  owner_key text,
  kind text not null,
  note text not null,
  photo text,
  lat double precision not null,
  lng double precision not null,
  host_id text,
  place_label text not null,
  example boolean not null default false,
  example_joins integer not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create table if not exists joy_joins (
  moment_id text not null references joy_moments(id) on delete cascade,
  owner_key text not null,
  joined_at timestamptz not null default now(),
  primary key (moment_id, owner_key)
);

insert into joy_moments (
  id, owner_key, kind, note, photo, lat, lng, host_id, place_label, example, example_joins, expires_at
) values
  (
    'joy-shore-sunset',
    null,
    'sunset',
    'Example joy moment · sunset gathering at the example shore',
    null,
    9.748,
    99.978,
    'host-shore',
    'Example host · Koh Phangan shore',
    true,
    3,
    now() + interval '20 years'
  ),
  (
    'joy-lisbon-meal',
    null,
    'meal',
    'Example joy moment · shared meal at the example table',
    null,
    38.722,
    -9.139,
    'host-table',
    'Example host · Lisbon table',
    true,
    2,
    now() + interval '20 years'
  ),
  (
    'joy-bali-play',
    null,
    'play',
    'Example joy moment · evening play at the example retreat',
    null,
    -8.410,
    115.189,
    'host-retreat',
    'Example host · Bali retreat',
    true,
    1,
    now() + interval '20 years'
  )
on conflict (id) do nothing;
