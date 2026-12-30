create table if not exists builders_live_cache (
  cache_key text primary key,
  etag text,
  body text not null,
  fetched_at timestamptz not null default now()
);

create table if not exists builders_live_merged (
  pr_number integer primary key,
  builder_id text not null,
  title text not null,
  url text not null,
  posted_at timestamptz not null default now()
);

create table if not exists builder_talk (
  id text primary key,
  builder_id text not null,
  owner_key text,
  author_label text not null,
  body text not null,
  source text not null,
  github_url text,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists builder_talk_builder_idx
  on builder_talk (builder_id, created_at desc);

create table if not exists builder_talk_rate (
  owner_key text primary key,
  window_start timestamptz not null,
  hits integer not null
);
