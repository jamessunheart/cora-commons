alter table player_state add column if not exists operator_mode text not null default 'human';
alter table player_state add column if not exists operator_feedback integer not null default 50;
alter table player_state add column if not exists honest_contributions integer not null default 0;

alter table mentor_accounts add column if not exists trust integer not null default 74;
alter table mentor_accounts add column if not exists mode text not null default 'assisted';
alter table mentor_accounts add column if not exists honest_contributions integer not null default 8;
alter table mentor_accounts add column if not exists charter_compliance integer not null default 92;
alter table mentor_accounts add column if not exists feedback integer not null default 84;

create table if not exists operator_notes (
  owner_key text not null,
  operator_id text not null,
  feedback integer not null,
  updated_at timestamptz not null default now(),
  primary key (owner_key, operator_id)
);
