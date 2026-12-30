create table if not exists build_offers (
  id text primary key,
  owner_key text not null,
  gift text not null,
  words text not null,
  reply text,
  replied_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists build_offers_owner_idx on build_offers (owner_key);
create index if not exists build_offers_time_idx on build_offers (created_at desc);
