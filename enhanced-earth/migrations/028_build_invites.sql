create table if not exists build_invites (
  code text primary key,
  inviter_key text not null,
  display_name text not null,
  created_at timestamptz not null default now()
);

create index if not exists build_invites_inviter_idx on build_invites (inviter_key);

create table if not exists build_invite_joins (
  id text primary key,
  code text not null references build_invites (code),
  joiner_key text not null,
  joined_at timestamptz not null default now(),
  unique (code, joiner_key)
);
