-- Post-hardening checks: public invoker RPCs; definer helpers in non-exposed schema.
with expected_tables(name) as (
 values ('admin_members'),('campaigns'),('community_snapshot'),('daily_targets'),
 ('events'),('library'),('plans'),('preferences'),('themes'),('feedback'),('costs'),
 ('extra_library'),('extra_days'),('extra_counts')
), expected_functions(signature,anonymous) as (
 values ('ghiras_submit(jsonb)',false),('ghiras_totals()',true),
 ('ghiras_report()',false),('ghiras_is_admin()',false),
 ('ghiras_extra_sync(uuid,date,jsonb)',false)
), private_tables(name) as (
 values ('extra_days'),('extra_counts'),('daily_targets'),('events')
)
select 'Missing table or RLS' issue, t.name object_name from expected_tables t
 left join pg_class c on c.oid=to_regclass('public.ghiras_'||t.name)
 where c.relkind is distinct from 'r' or not coalesce(c.relrowsecurity,false)
union all
select 'Check public invoker, search path or execute privileges',f.signature
 from expected_functions f left join pg_proc p on p.oid=to_regprocedure('public.'||f.signature)
 where p.oid is null or p.prosecdef
 or not coalesce(p.proconfig @> array['search_path=""'],false)
 or has_function_privilege('anon',p.oid,'execute')<>f.anonymous
 or not has_function_privilege('authenticated',p.oid,'execute')
union all
select 'Check private helper privileges',f.signature
 from expected_functions f left join pg_proc p on p.oid=to_regprocedure('ghiras_private.'||f.signature)
 where p.oid is null or not p.prosecdef or not coalesce(p.proconfig @> array['search_path=""'],false)
 or has_function_privilege('anon',p.oid,'execute')<>f.anonymous
 or not has_function_privilege('authenticated',p.oid,'execute')
 or exists(select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee=0 and a.privilege_type='EXECUTE')
union all
select 'Check ledger privileges',name from private_tables
 join pg_class c on c.oid=to_regclass('public.ghiras_'||name)
 where has_any_column_privilege('anon',c.oid,'select,insert,update,references')
 or has_table_privilege('anon',c.oid,'delete,truncate,trigger')
 or has_any_column_privilege('authenticated',c.oid,'insert,update,references')
 or has_table_privilege('authenticated',c.oid,'delete,truncate,trigger')
 or not has_table_privilege('authenticated',c.oid,'select')
union all
select 'Check extra privacy policy',name from private_tables t
 where name like 'extra_%' and
 (select count(*)<>1 or not coalesce(bool_and(cmd='SELECT' and roles='{authenticated}'
 and regexp_replace(qual,'\s','','g')='(user_id=(SELECTauth.uid()ASuid))'),false)
 from pg_policies where schemaname='public' and tablename='ghiras_'||t.name);
