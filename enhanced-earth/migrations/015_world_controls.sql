create table if not exists world_control_log (
  id bigserial primary key,
  actor_key text not null,
  actor_label text not null,
  control text not null,
  old_value text not null,
  new_value text not null,
  reverted boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists world_control_log_actor_idx
  on world_control_log (actor_key, created_at desc);

create table if not exists state_action_rate (
  actor_key text primary key,
  window_start timestamptz not null,
  hits integer not null
);
