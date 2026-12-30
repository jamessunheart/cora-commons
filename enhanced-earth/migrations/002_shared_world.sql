alter table player_state add column if not exists agreed_at timestamptz;
alter table player_state add column if not exists membership_level text not null default 'explorer';
alter table player_state add column if not exists operator_on boolean not null default false;
alter table player_state add column if not exists upkeep_paid integer not null default 0;

create table if not exists world_fund (
  id text primary key,
  points integer not null default 0,
  operator_points integer not null default 0,
  updated_at timestamptz not null default now()
);

insert into world_fund (id, points, operator_points)
values ('world', 0, 0)
on conflict (id) do nothing;

create table if not exists visions (
  id bigserial primary key,
  owner_key text not null,
  title text not null,
  region_id text not null,
  pillar text not null,
  created_at timestamptz not null default now()
);

create table if not exists vision_supports (
  vision_id bigint not null,
  owner_key text not null,
  created_at timestamptz not null default now(),
  primary key (vision_id, owner_key)
);

create table if not exists world_events (
  id bigserial primary key,
  avatar_name text not null,
  kind text not null,
  summary text not null,
  points_delta integer not null default 0,
  example boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists ai_tasks (
  id bigserial primary key,
  owner_key text not null,
  goal text not null,
  outcome text not null,
  points_delta integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists operator_log (
  id bigserial primary key,
  owner_key text not null,
  summary text not null,
  to_operator integer not null default 0,
  to_fund integer not null default 0,
  created_at timestamptz not null default now()
);
