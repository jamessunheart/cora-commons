create table if not exists operator_nodes (
  id text primary key,
  owner_key text,
  mentor_id text,
  parent_id text,
  name text not null,
  depth integer not null,
  trust integer not null,
  mode text not null default 'assisted',
  task text not null default '',
  credits_earned integer not null default 0,
  upkeep_paid integer not null default 0,
  reverted boolean not null default false,
  example boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists operator_actions (
  id bigserial primary key,
  node_id text not null,
  summary text not null,
  reverted boolean not null default false,
  created_at timestamptz not null default now()
);
