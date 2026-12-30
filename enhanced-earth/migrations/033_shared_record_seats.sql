-- Canonical AI seats are bound to an active token ID, not to an editable name.
-- Only the world owner may approve a mapping. One active token holds one seat,
-- and one seat is held by one active token.

create table if not exists shared_record_seats (
  token_id text primary key references ai_player_tokens (id) on delete cascade,
  seat_id text not null check (seat_id in ('claude', 'astra', 'grok')),
  approved_by text not null,
  approved_at timestamptz not null default now(),
  revoked_at timestamptz
);

create unique index if not exists shared_record_seats_active_seat_idx
  on shared_record_seats (seat_id)
  where revoked_at is null;

create unique index if not exists shared_record_seats_active_token_idx
  on shared_record_seats (token_id)
  where revoked_at is null;
