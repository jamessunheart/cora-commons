create table if not exists player_state (
  owner_key text primary key,
  intro_seen boolean not null default false,
  avatar_name text,
  region_id text,
  contribution text,
  stage text not null default 'Moment',
  points integer not null default 0,
  credits integer not null default 0,
  play_for_me boolean not null default false,
  last_tick_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists player_history (
  id bigserial primary key,
  owner_key text not null,
  kind text not null,
  summary text not null,
  points_delta integer not null default 0,
  credits_delta integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists player_history_owner_created
  on player_history (owner_key, created_at desc);
