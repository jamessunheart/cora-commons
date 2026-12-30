alter table player_state add column if not exists consent_mentor boolean not null default true;
alter table player_state add column if not exists consent_operator boolean not null default false;
alter table player_state add column if not exists consent_drone boolean not null default true;
alter table player_state add column if not exists consent_autonomous boolean not null default false;
alter table player_state add column if not exists consent_missions boolean not null default true;
alter table player_state add column if not exists left_world boolean not null default false;

create table if not exists world_heartbeat (
  id text primary key,
  paused boolean not null default false,
  last_tick_at timestamptz,
  optimization integer not null default 0,
  last_summary text not null default ''
);

insert into world_heartbeat (id) values ('world') on conflict (id) do nothing;

create table if not exists missions (
  id text primary key,
  goal text not null,
  region_id text not null,
  pillar text not null,
  credit_reward integer not null,
  status text not null default 'invited',
  example boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists region_glow (
  region_id text primary key,
  glow integer not null default 0
);

create table if not exists optimization_history (
  id bigserial primary key,
  score integer not null,
  created_at timestamptz not null default now()
);

create table if not exists news_editions (
  id bigserial primary key,
  edition_date text not null,
  headline text not null,
  body text not null,
  example boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists heartbeat_log (
  id bigserial primary key,
  summary text not null,
  reverted boolean not null default false,
  created_at timestamptz not null default now()
);
