alter table player_state add column if not exists guest boolean not null default false;
alter table player_state add column if not exists hidden boolean not null default false;
alter table player_state add column if not exists claimed_at timestamptz;

alter table world_heartbeat add column if not exists pause_new_joins boolean not null default false;

create table if not exists guest_secret (
  id text primary key,
  secret text not null
);

create table if not exists guest_issues (
  id bigserial primary key,
  ip_hash text not null,
  guest_key text not null,
  created_at timestamptz not null default now()
);

create index if not exists guest_issues_ip_created
  on guest_issues (ip_hash, created_at desc);
