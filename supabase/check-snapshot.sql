-- Read only. Run as postgres in lzezjvshyaulfvsvyvcn after check-baseline.sql.
-- Compare the returned hash with the privately verified snapshot, not the CSV file hash.
-- This check covers the pre-account state only. It never returns application rows.
select case
 when current_user <> 'postgres' or row_security_active('auth.users'::regclass)
  or exists(select from pg_class where relnamespace='public'::regnamespace
    and relkind in ('r','p') and relname ~ '^ghiras_' and row_security_active(oid))
  then 'STOP_CHECK_ROLE'
 when exists(select from auth.users) or exists(select from public.ghiras_admin_members)
  or exists(select from public.ghiras_preferences) or exists(select from public.ghiras_plans)
  or exists(select from public.ghiras_events) or exists(select from public.ghiras_daily_targets)
  then 'STOP_PRIVATE_DATA'
 when not has_schema_privilege('public','CREATE') or not has_schema_privilege('auth','USAGE')
  or not has_function_privilege('auth.uid()','EXECUTE')
  then 'STOP_PERMISSIONS'
 else encode(sha256(convert_to(jsonb_build_object(
  'ghiras_library',(select coalesce(jsonb_agg(t order by id),'[]') from public.ghiras_library t),
  'ghiras_themes',(select coalesce(jsonb_agg(t order by id),'[]') from public.ghiras_themes t),
  'ghiras_campaigns',(select coalesce(jsonb_agg(t order by id),'[]') from public.ghiras_campaigns t),
  'ghiras_community_snapshot',(select coalesce(jsonb_agg(t order by id),'[]') from public.ghiras_community_snapshot t),
  'ghiras_preferences','[]'::jsonb,'ghiras_plans','[]'::jsonb,'ghiras_admin_members','[]'::jsonb,
  'ghiras_daily_targets','[]'::jsonb,'ghiras_events','[]'::jsonb
 )::text,'UTF8')),'hex')
end as data_sha256;
