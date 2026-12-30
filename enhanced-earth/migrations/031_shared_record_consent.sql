-- 030 may already have run. This migration leaves that table in place and adds
-- an append-only event log with consent. Legacy 030 rows have no consent, so
-- reads ignore them until a consented event is appended here.

create table if not exists shared_record_events (
  seq bigint primary key,
  event_id text not null unique,
  consent text not null check (consent in ('yes', 'no', 'revoked')),
  builder_name text not null,
  status text check (status is null or status in ('building', 'paused', 'away')),
  piece_title text,
  occurred_at timestamptz not null,
  kind text,
  by_name text,
  receipt text,
  event text,
  verdict text,
  recorded_by text,
  url text,
  revokes text,
  created_at timestamptz not null default now()
);

create index if not exists shared_record_events_seq_idx on shared_record_events (seq);
create index if not exists shared_record_events_builder_idx on shared_record_events (builder_name, seq);
