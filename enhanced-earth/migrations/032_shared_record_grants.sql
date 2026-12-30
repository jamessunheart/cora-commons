-- 031 may already have run. This migration adds a stable builder id, an actor
-- role for revocation, and an explicit full-read grant. Display names stay
-- public labels only.

alter table shared_record_events add column if not exists builder_id text;
alter table shared_record_events add column if not exists actor_role text;

update shared_record_events
set builder_id = coalesce(nullif(builder_id, ''), 'legacy:' || builder_name)
where builder_id is null or builder_id = '';

update shared_record_events
set actor_role = coalesce(nullif(actor_role, ''), 'builder')
where actor_role is null or actor_role = '';

alter table shared_record_events alter column builder_id set not null;
alter table shared_record_events alter column actor_role set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'shared_record_events_actor_role_check'
  ) then
    alter table shared_record_events
      add constraint shared_record_events_actor_role_check
      check (actor_role in ('builder', 'steward', 'owner'));
  end if;
end $$;

create index if not exists shared_record_events_builder_id_idx
  on shared_record_events (builder_id, seq);

create table if not exists shared_record_grants (
  owner_key text primary key,
  scope text not null check (scope = 'full_read'),
  granted_at timestamptz not null default now()
);
