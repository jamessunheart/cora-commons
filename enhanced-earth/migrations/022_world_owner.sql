create table if not exists world_owner (
  id text primary key,
  owner_key text,
  claim_hash text,
  retrieval_hash text,
  claimed_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists world_owner_log (
  id bigserial primary key,
  action text not null,
  actor_key text,
  detail text not null,
  created_at timestamptz not null default now()
);

create table if not exists owner_claim_rate (
  ip_hash text primary key,
  window_start timestamptz not null,
  hits integer not null
);
