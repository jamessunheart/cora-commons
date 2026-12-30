create table if not exists real_quest_completions (
  issue_number integer primary key,
  pr_number integer not null,
  builder_id text not null,
  builder_name text not null,
  title text not null,
  reward integer not null,
  lat double precision not null,
  lng double precision not null,
  place text not null,
  credited_owner text,
  completed_at timestamptz not null default now()
);
