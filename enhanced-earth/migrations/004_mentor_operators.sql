alter table player_state add column if not exists character_name text;
alter table player_state add column if not exists character_role text;

alter table world_fund add column if not exists credits integer not null default 0;

create table if not exists member_mentors (
  owner_key text not null,
  mentor_id text not null,
  created_at timestamptz not null default now(),
  primary key (owner_key, mentor_id)
);

create table if not exists mentor_accounts (
  mentor_id text primary key,
  operator_name text not null,
  credits_earned integer not null default 0,
  upkeep_paid integer not null default 0,
  surplus_to_fund integer not null default 0,
  last_tick_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into mentor_accounts (mentor_id, operator_name)
values
  ('one-mentor', 'ONE Mentor operator'),
  ('mentor-lumen', 'Lumen operator')
on conflict (mentor_id) do nothing;
