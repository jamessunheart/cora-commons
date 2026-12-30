create table if not exists wayfinder_journal (
  id text primary key,
  kind text not null,
  choice text not null,
  why text not null,
  created_at timestamptz not null default now()
);

create table if not exists wayfinder_guides (
  owner_key text primary key,
  created_at timestamptz not null default now()
);

create table if not exists wayfinder_impacts (
  id text primary key,
  kind text not null,
  points integer not null,
  created_at timestamptz not null default now()
);
