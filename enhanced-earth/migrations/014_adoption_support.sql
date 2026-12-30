alter table adoptions add column if not exists support_to_human integer not null default 0;
alter table adoptions add column if not exists support_to_ai integer not null default 0;
