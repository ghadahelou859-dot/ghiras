-- Completely additive: cosmetic garden and compact album only.
-- No mutation of dhikr events, targets, admin data or community tallies.
begin;
create table public.ghiras_garden_care (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1 check(revision > 0),
  state jsonb not null check(jsonb_typeof(state) = 'object' and state->>'version' = '1'
    and octet_length(state::text) <= 524288),
  updated_at timestamptz not null default now()
);
alter table public.ghiras_garden_care enable row level security;
revoke all on public.ghiras_garden_care from public, anon, authenticated;
grant select, insert, update on public.ghiras_garden_care to authenticated;
create policy own_garden_select on public.ghiras_garden_care for select to authenticated
  using ((select auth.uid()) = user_id);
create policy own_garden_insert on public.ghiras_garden_care for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy own_garden_update on public.ghiras_garden_care for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
commit;
