alter table player_state add column if not exists member_id text;
alter table player_state add column if not exists mentor_id text not null default 'one-mentor';
alter table player_state add column if not exists offers_mentor boolean not null default false;
alter table player_state add column if not exists operator_choice boolean not null default false;

create unique index if not exists player_state_member_id
  on player_state (member_id)
  where member_id is not null;

create table if not exists mentor_checks (
  mentee_key text not null,
  milestone_id text not null,
  checked_by text not null,
  created_at timestamptz not null default now(),
  primary key (mentee_key, milestone_id)
);

create table if not exists mentor_rewards (
  id bigserial primary key,
  mentor_id text not null,
  mentee_name text not null,
  reached_level text not null,
  mentor_points integer not null default 0,
  fund_points integer not null default 0,
  example boolean not null default false,
  created_at timestamptz not null default now()
);
