-- Only on lzezjvshyaulfvsvyvcn. Read-only metadata, no application rows.
-- Compare the output with docs/ghiras-schema-reference.sql before applying DDL.
begin read only;
select c.relname, c.relrowsecurity, c.relforcerowsecurity,
       pg_get_userbyid(c.relowner) as owner,
       array_agg(a.attname || ' ' || format_type(a.atttypid,a.atttypmod)
                 order by a.attnum) as columns
from pg_catalog.pg_class c join pg_catalog.pg_attribute a on a.attrelid=c.oid
where c.relnamespace='public'::regnamespace and c.relname ~ '^ghiras_'
  and c.relkind in ('r','p','v','m') and a.attnum>0 and not a.attisdropped
group by c.oid,c.relname,c.relrowsecurity,c.relforcerowsecurity,c.relowner order by 1;
select tablename,policyname,roles,cmd,qual,with_check from pg_catalog.pg_policies
where schemaname='public' and tablename ~ '^ghiras_' order by 1,2;
select table_name,grantee,privilege_type from information_schema.table_privileges
where table_schema='public' and table_name ~ '^ghiras_' and grantee in ('anon','authenticated','PUBLIC')
order by 1,2,3;
select conrelid::regclass,conname,pg_get_constraintdef(oid) from pg_catalog.pg_constraint
where connamespace='public'::regnamespace and conname ~ '^ghiras_' and contype in ('p','u','c','f','x') order by 2;
select proname,prosecdef,proconfig,proacl from pg_catalog.pg_proc
where pronamespace='public'::regnamespace and proname ~ '^ghiras_' order by 1;
select current_user,has_schema_privilege('public','CREATE') as can_create,
 has_schema_privilege('auth','USAGE') as auth_usage,
 has_function_privilege('auth.uid()','EXECUTE') as can_read_uid;
commit;
