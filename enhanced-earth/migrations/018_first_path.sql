alter table player_state add column if not exists founding_five boolean not null default false;
alter table player_state add column if not exists first_path_done boolean not null default false;
alter table player_state add column if not exists builder_invite text;
alter table player_state add column if not exists first_mission text;
alter table player_state add column if not exists adopted_founder text;

create unique index if not exists player_builder_invite_uidx
  on player_state (builder_invite)
  where builder_invite is not null;

update player_state
set first_path_done = true
where avatar_name is not null;

update player_state
set founding_five = true
where owner_key in (
  select owner_key from (
    select owner_key
    from player_state
    where avatar_name is not null
      and coalesce(player_kind, 'human') <> 'ai'
    order by created_at asc, owner_key asc
    limit 5
  ) as first_humans
);
