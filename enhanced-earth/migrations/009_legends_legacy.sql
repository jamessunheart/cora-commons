alter table ghosts add column if not exists resonance integer not null default 0;

alter table player_state add column if not exists legend_guide text;
alter table player_state add column if not exists invited_by_code text;

create table if not exists legend_principle_invites (
  id text primary key,
  legend_id text not null,
  owner_key text,
  principle text not null,
  region_id text not null,
  reason text not null,
  goal text not null,
  credit_reward integer not null default 6,
  status text not null default 'invited',
  example boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists legend_resonance (
  id bigserial primary key,
  legend_id text not null,
  person_name text not null,
  region_id text not null,
  principle text not null,
  work text not null default '',
  owner_key text,
  example boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists legend_spreads (
  id text primary key,
  legend_id text not null,
  inviter_key text,
  inviter_name text not null,
  inviter_region_id text not null,
  principle text not null,
  referral_code text not null unique,
  newcomer_name text,
  newcomer_region_id text,
  status text not null default 'open',
  example boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists legacy_covenants (
  id text primary key,
  owner_key text,
  author_name text not null,
  legend_name text not null,
  principles text not null,
  mission text not null,
  voice text not null,
  boundaries text not null,
  stewards text not null,
  sayings text not null default '[]',
  decisions text not null default '[]',
  consent boolean not null default false,
  status text not null default 'draft',
  example boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists legend_asks (
  id bigserial primary key,
  covenant_id text not null,
  owner_key text not null,
  situation text not null,
  answer text not null,
  cited text not null,
  created_at timestamptz not null default now()
);

create table if not exists legend_decision_scopes (
  owner_key text not null,
  covenant_id text not null,
  scope text not null,
  project_name text,
  opted_in boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (owner_key, covenant_id)
);

create table if not exists legend_decisions (
  id bigserial primary key,
  covenant_id text not null,
  owner_key text not null,
  project_name text,
  scope text not null,
  question text not null,
  decision text not null,
  reverted boolean not null default false,
  overridden boolean not null default false,
  created_at timestamptz not null default now()
);
