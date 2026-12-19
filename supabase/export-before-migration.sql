-- Ghiras only: lzezjvshyaulfvsvyvcn, Supabase SQL Editor as postgres.
-- Single consistent read. Download the one result row as CSV. Keep it private.
-- Do not export private records if an account has been created in the meantime.
with relations as (
 select c.oid, c.relname as name, c.relrowsecurity as rls, c.relforcerowsecurity as forced,
        row_security_active(c.oid) as filtered
 from pg_catalog.pg_class c
 where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and c.relname ~ '^ghiras_'
), checks as (
 select case
  when current_user <> 'postgres' or row_security_active('auth.users'::regclass) then 'STOP_USE_POSTGRES'
  when (select count(*) from relations)<>9 or exists(select from relations where filtered or not rls)
    then 'STOP_CHECK_SCOPE_OR_RLS'
  when exists(select from auth.users) or exists(select from public.ghiras_admin_members)
    or exists(select from public.ghiras_preferences) or exists(select from public.ghiras_plans)
    or exists(select from public.ghiras_events) or exists(select from public.ghiras_daily_targets)
    then 'STOP_PRIVATE_DATA_REQUIRES_FULL_BACKUP'
  when exists(select from pg_catalog.pg_proc where pronamespace='public'::regnamespace and proname ~ '^ghiras_')
    or exists(select from pg_catalog.pg_trigger where tgrelid in (select oid from relations) and not tgisinternal)
    then 'STOP_REVIEW_FUNCTIONS_OR_TRIGGERS'
 end as problem
), metadata as (
 select jsonb_build_object(
 'tables',(select jsonb_agg(jsonb_build_array(name,rls,forced)) from relations),
 'columns',(select jsonb_agg(jsonb_build_array(r.name,a.attname,format_type(a.atttypid,a.atttypmod),
  a.attnotnull,pg_get_expr(d.adbin,d.adrelid),a.attidentity,a.attgenerated))
  from relations r join pg_attribute a on a.attrelid=r.oid
  left join pg_attrdef d on d.adrelid=r.oid and d.adnum=a.attnum
  where a.attnum>0 and not a.attisdropped),
 'constraints',(select jsonb_agg(jsonb_build_array(r.name,k.conname,pg_get_constraintdef(k.oid),k.convalidated))
  from relations r join pg_constraint k on k.conrelid=r.oid where k.contype in ('p','u','c','f','x')),
 'indexes',(select jsonb_agg(jsonb_build_array(tablename,indexname,indexdef))
  from pg_indexes where schemaname='public' and tablename ~ '^ghiras_'),
 'policies',(select jsonb_agg(jsonb_build_array(tablename,policyname,permissive,roles,cmd,qual,with_check))
  from pg_policies where schemaname='public' and tablename ~ '^ghiras_'),
 'grants',(select jsonb_agg(jsonb_build_array(table_name,grantee,privilege_type,is_grantable))
  from information_schema.table_privileges where table_schema='public' and table_name ~ '^ghiras_'
  and grantee in ('PUBLIC','anon','authenticated','service_role') and privilege_type<>'MAINTAIN'),
 'column_grants',(select jsonb_agg(jsonb_build_array(r.name,a.attname,a.attacl::text))
  from relations r join pg_attribute a on a.attrelid=r.oid where a.attacl is not null)
 ) as catalog
), snapshot as (
 select problem, case when problem is null then jsonb_build_object(
 'format','ghiras-before-v1','captured',statement_timestamp(),'catalog',catalog,
 'rows',jsonb_build_object(
 'ghiras_library', (select coalesce(jsonb_agg(t),'[]') from public.ghiras_library t),
 'ghiras_themes', (select coalesce(jsonb_agg(t),'[]') from public.ghiras_themes t),
 'ghiras_campaigns', (select coalesce(jsonb_agg(t),'[]') from public.ghiras_campaigns t),
 'ghiras_community_snapshot', (select coalesce(jsonb_agg(t),'[]') from public.ghiras_community_snapshot t),
 'ghiras_preferences','[]'::jsonb,'ghiras_plans','[]'::jsonb,'ghiras_admin_members','[]'::jsonb,
 'ghiras_daily_targets','[]'::jsonb,'ghiras_events','[]'::jsonb
 )::text)::text end as payload from checks cross join metadata
)
select coalesce(problem,'GHIRAS1.'||encode(sha256(convert_to(payload,'UTF8')),'hex')||'.'||
 replace(encode(convert_to(payload,'UTF8'),'base64'),chr(10),'')) as ghiras_backup from snapshot;
