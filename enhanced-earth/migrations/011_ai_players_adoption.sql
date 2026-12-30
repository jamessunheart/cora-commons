alter table player_state add column if not exists player_kind text not null default 'human';

create table if not exists ai_player_tokens (
  id text primary key,
  token_hash text not null unique,
  agent_name text not null,
  issued_by text not null,
  owner_key text not null unique,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table if not exists ai_action_log (
  id bigserial primary key,
  token_id text not null,
  owner_key text not null,
  action text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists ai_action_log_token_created
  on ai_action_log (token_id, created_at desc);

create table if not exists ai_rate_windows (
  token_id text primary key,
  window_start timestamptz not null,
  hits integer not null default 0
);

create table if not exists adoptions (
  id text primary key,
  direction text not null,
  human_owner text not null,
  ai_owner text,
  ai_ref text not null,
  ai_name text not null,
  ai_kind text not null,
  role text not null,
  scope text not null,
  status text not null,
  story text not null default '',
  started_at timestamptz,
  ended_at timestamptz,
  ended_by text,
  overridden boolean not null default false,
  example boolean not null default false,
  from_lat double precision not null default 0,
  from_lng double precision not null default 0,
  to_lat double precision not null default 0,
  to_lng double precision not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists adoptions_human_status
  on adoptions (human_owner, status);
