create table if not exists shared_record_rows (
  id text primary key,
  kind text not null,
  by_name text not null,
  receipt text,
  added timestamptz not null,
  event text not null,
  verdict text,
  recorded_by text,
  url text
);

create index if not exists shared_record_added_idx on shared_record_rows (added desc);
