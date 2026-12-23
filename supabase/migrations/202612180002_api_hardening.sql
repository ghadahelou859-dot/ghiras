-- Retain the existing RPC contract; only checked private implementations run
-- with elevated table permissions. No rows are changed.
begin;
create schema ghiras_private;
revoke all on schema ghiras_private from public,anon,authenticated;
grant usage on schema ghiras_private to anon,authenticated;

alter function public.ghiras_is_admin() set schema ghiras_private;
alter function public.ghiras_totals() set schema ghiras_private;
alter function public.ghiras_submit(jsonb) set schema ghiras_private;
alter function public.ghiras_report() set schema ghiras_private;
alter function public.ghiras_extra_sync(uuid,date,jsonb) set schema ghiras_private;

-- Explicitly scope existing elevated functions; the private schema is not
-- added to PostgREST's exposed schemas.
revoke all on all functions in schema ghiras_private from public,anon,authenticated;
grant execute on function ghiras_private.ghiras_totals() to anon,authenticated;
grant execute on function ghiras_private.ghiras_is_admin(), ghiras_private.ghiras_submit(jsonb),
 ghiras_private.ghiras_report(),ghiras_private.ghiras_extra_sync(uuid,date,jsonb) to authenticated;

create function public.ghiras_is_admin() returns boolean
language sql stable security invoker set search_path='' as $$
 select ghiras_private.ghiras_is_admin()
$$;
create function public.ghiras_totals() returns jsonb
language sql stable security invoker set search_path='' as $$
 select ghiras_private.ghiras_totals()
$$;
create function public.ghiras_submit(batch jsonb) returns void
language sql security invoker set search_path='' as $$
 select ghiras_private.ghiras_submit(batch)
$$;
create function public.ghiras_report() returns jsonb
language sql stable security invoker set search_path='' as $$
 select ghiras_private.ghiras_report()
$$;
create function public.ghiras_extra_sync(device uuid,local_today date,updates jsonb) returns jsonb
language sql security invoker set search_path='' as $$
 select ghiras_private.ghiras_extra_sync(device,local_today,updates)
$$;
revoke all on function public.ghiras_is_admin(),public.ghiras_totals(),public.ghiras_submit(jsonb),
 public.ghiras_report(),public.ghiras_extra_sync(uuid,date,jsonb) from public,anon,authenticated;
grant execute on function public.ghiras_totals() to anon,authenticated;
grant execute on function public.ghiras_is_admin(),public.ghiras_submit(jsonb),public.ghiras_report(),
 public.ghiras_extra_sync(uuid,date,jsonb) to authenticated;

-- Consolidate duplicate SELECT policies. Separate the authenticated and
-- anonymous policies so anon does not need permission to call the admin helper.
do $$
declare r record;
begin
 for r in select * from (values
  ('ghiras_campaigns','manage_content','published_campaigns','published'),
  ('ghiras_extra_library','manage_extra','published_extra','published'),
  ('ghiras_library','manage_content','published_library','published'),
  ('ghiras_themes','manage_content','read_current_themes',
   'published and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())')
 ) t(tbl,old_manage,old_read,visible)
 loop
  execute format('drop policy %I on public.%I',r.old_manage,r.tbl);
  execute format('drop policy %I on public.%I',r.old_read,r.tbl);
  execute format('create policy public_content on public.%I for select to anon using (%s)',r.tbl,r.visible);
  execute format('create policy signed_in_content on public.%I for select to authenticated using ((%s) or (select ghiras_private.ghiras_is_admin()))',r.tbl,r.visible);
  execute format('create policy admin_insert on public.%I for insert to authenticated with check ((select ghiras_private.ghiras_is_admin()))',r.tbl);
  execute format('create policy admin_update on public.%I for update to authenticated using ((select ghiras_private.ghiras_is_admin())) with check ((select ghiras_private.ghiras_is_admin()))',r.tbl);
 end loop;
end $$;
commit;
