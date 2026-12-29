create table if not exists mechanic_play (
  owner_key text not null,
  flag text not null,
  payload text not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (owner_key, flag)
);

create table if not exists shared_mechanic (
  id text primary key,
  flag text not null,
  owner_key text,
  payload text not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists shared_mechanic_flag_created
  on shared_mechanic (flag, created_at desc);
