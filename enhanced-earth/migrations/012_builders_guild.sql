alter table player_state add column if not exists guild_role text;
alter table player_state add column if not exists builder_badge boolean not null default false;

create table if not exists mechanic_proposals (
  id text primary key,
  owner_key text not null,
  author_name text not null,
  title text not null,
  summary text not null,
  status text not null,
  support_count integer not null default 0,
  test_link text,
  feature_flag text,
  review_note text,
  example boolean not null default false,
  created_at timestamptz not null default now(),
  merged_at timestamptz
);

create index if not exists mechanic_proposals_status_created
  on mechanic_proposals (status, created_at desc);

create table if not exists mechanic_supports (
  proposal_id text not null,
  owner_key text not null,
  created_at timestamptz not null default now(),
  primary key (proposal_id, owner_key)
);

create table if not exists mechanic_flags (
  flag text primary key,
  enabled boolean not null default false,
  proposal_id text,
  updated_at timestamptz not null default now()
);

create table if not exists hall_of_builders (
  id text primary key,
  owner_key text,
  builder_name text not null,
  mechanic_title text not null,
  proposal_id text,
  credits integer not null default 0,
  example boolean not null default false,
  created_at timestamptz not null default now()
);
