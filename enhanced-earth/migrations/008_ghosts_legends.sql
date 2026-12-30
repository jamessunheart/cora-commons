create table if not exists ghosts (
  id text primary key,
  kind text not null,
  inspired_by text,
  name text not null,
  region_id text not null,
  role text not null,
  focus text not null,
  credits integer not null default 0,
  points integer not null default 0,
  attached_owner text,
  adopted_at timestamptz,
  on_mission boolean not null default false
);
