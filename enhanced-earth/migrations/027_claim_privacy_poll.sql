alter table world_owner add column if not exists claim_expires_at timestamptz;
alter table world_owner add column if not exists claim_cipher text;
alter table world_owner add column if not exists retrieval_cipher text;

alter table player_state add column if not exists public_display boolean not null default false;

create table if not exists owner_claim_retrieval_rate (
  ip_hash text primary key,
  window_start timestamptz not null,
  hits integer not null
);
