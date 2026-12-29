alter table player_state add column if not exists host_name_public boolean not null default false;
alter table player_state add column if not exists deleted_at timestamptz;

create table if not exists ai_issuer_rate (
  issued_by text primary key,
  window_start timestamptz not null,
  hits integer not null default 0
);
