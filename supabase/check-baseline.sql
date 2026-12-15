-- Baseline comparison: expected result is zero rows. Compare deparsed predicates as
-- well as names. Different PostgreSQL formatting requires manual review.
with predicates as (
 select '(( SELECT auth.uid() AS uid) = user_id)'::text as own,
 '(published AND ((starts_at IS NULL) OR (starts_at <= now())) AND ((ends_at IS NULL) OR (ends_at > now())))'::text as active
), expected as (
 select 'ghiras_'||specs.t as tablename, policyname, cmd, 'PERMISSIVE' as permissive,
        case when private then '{authenticated}' else '{anon,authenticated}' end as roles,
        qual, with_check
 from predicates cross join lateral (values
  ('campaigns','published_campaigns','SELECT',false,'published',null),
  ('community_snapshot','public_community_totals','SELECT',false,'true',null),
  ('library','published_library','SELECT',false,'published',null),
  ('themes','read_current_themes','SELECT',false,active,null),
  ('daily_targets','own_daily_targets_select','SELECT',true,own,null),
  ('events','own_events_select','SELECT',true,own,null),
  ('plans','own_plans_select','SELECT',true,own,null),
  ('plans','own_plans_insert','INSERT',true,null,own),
  ('plans','own_plans_update','UPDATE',true,own,own),
  ('preferences','own_preferences_select','SELECT',true,own,null),
  ('preferences','own_preferences_insert','INSERT',true,null,own),
  ('preferences','own_preferences_update','UPDATE',true,own,own)
 ) specs(t,policyname,cmd,private,qual,with_check)
), actual as (
 select tablename::text,policyname::text,cmd,permissive,roles::text,qual,with_check
 from pg_catalog.pg_policies where schemaname='public' and tablename ~ '^ghiras_'
), baseline(rel,con,definition) as (values
 ('ghiras_admin_members','ghiras_admin_members_pkey',$def$PRIMARY KEY (user_id)$def$),
 ('ghiras_campaigns','ghiras_campaigns_check',$def$CHECK ((ends_at > starts_at))$def$),
 ('ghiras_campaigns','ghiras_campaigns_goal_check',$def$CHECK ((goal > 0))$def$),
 ('ghiras_campaigns','ghiras_campaigns_pkey',$def$PRIMARY KEY (id)$def$),
 ('ghiras_community_snapshot','ghiras_community_snapshot_id_check',$def$CHECK (id)$def$),
 ('ghiras_community_snapshot','ghiras_community_snapshot_participants_check',$def$CHECK ((participants >= 0))$def$),
 ('ghiras_community_snapshot','ghiras_community_snapshot_pkey',$def$PRIMARY KEY (id)$def$),
 ('ghiras_community_snapshot','ghiras_community_snapshot_total_count_check',$def$CHECK ((total_count >= 0))$def$),
 ('ghiras_daily_targets','ghiras_daily_targets_pkey',$def$PRIMARY KEY (plan_id, local_day)$def$),
 ('ghiras_daily_targets','ghiras_daily_targets_target_check',$def$CHECK (((target >= 1) AND (target <= 1000000)))$def$),
 ('ghiras_events','ghiras_events_check',$def$CHECK (((NOT community_eligible) OR (source = 'counter'::text)))$def$),
 ('ghiras_events','ghiras_events_count_delta_check',$def$CHECK ((((count_delta >= '-100000'::integer) AND (count_delta <= 100000)) AND (count_delta <> 0)))$def$),
 ('ghiras_events','ghiras_events_pkey',$def$PRIMARY KEY (id)$def$),
 ('ghiras_events','ghiras_events_source_check',$def$CHECK ((source = ANY (ARRAY['counter'::text, 'manual'::text])))$def$),
 ('ghiras_library','ghiras_library_arabic_text_check',$def$CHECK (((char_length(arabic_text) >= 1) AND (char_length(arabic_text) <= 2000)))$def$),
 ('ghiras_library','ghiras_library_pkey',$def$PRIMARY KEY (id)$def$),
 ('ghiras_library','ghiras_library_prescribed_count_check',$def$CHECK ((prescribed_count > 0))$def$),
 ('ghiras_plans','ghiras_plans_arabic_text_check',$def$CHECK (((char_length(arabic_text) >= 1) AND (char_length(arabic_text) <= 2000)))$def$),
 ('ghiras_plans','ghiras_plans_check',$def$CHECK (((start_count <= final_target) AND (current_target <= final_target)))$def$),
 ('ghiras_plans','ghiras_plans_current_target_check',$def$CHECK (((current_target >= 1) AND (current_target <= 1000000)))$def$),
 ('ghiras_plans','ghiras_plans_final_target_check',$def$CHECK (((final_target >= 1) AND (final_target <= 1000000)))$def$),
 ('ghiras_plans','ghiras_plans_id_user_id_key',$def$UNIQUE (id, user_id)$def$),
 ('ghiras_plans','ghiras_plans_mode_check',$def$CHECK ((mode = ANY (ARRAY['calendar'::text, 'adaptive'::text, 'fixed'::text])))$def$),
 ('ghiras_plans','ghiras_plans_pkey',$def$PRIMARY KEY (id)$def$),
 ('ghiras_plans','ghiras_plans_plant_check',$def$CHECK ((plant = ANY (ARRAY['olive'::text, 'palm'::text, 'rose'::text, 'flower'::text])))$def$),
 ('ghiras_plans','ghiras_plans_start_count_check',$def$CHECK (((start_count >= 1) AND (start_count <= 1000000)))$def$),
 ('ghiras_plans','ghiras_plans_step_count_check',$def$CHECK (((step_count >= 1) AND (step_count <= 1000000)))$def$),
 ('ghiras_plans','ghiras_plans_step_days_check',$def$CHECK (((step_days >= 1) AND (step_days <= 365)))$def$),
 ('ghiras_preferences','ghiras_preferences_pkey',$def$PRIMARY KEY (user_id)$def$),
 ('ghiras_themes','ghiras_themes_check',$def$CHECK (((starts_at IS NULL) OR (ends_at IS NULL) OR (ends_at > starts_at)))$def$),
 ('ghiras_themes','ghiras_themes_configuration_check',$def$CHECK ((jsonb_typeof(configuration) = 'object'::text))$def$),
 ('ghiras_themes','ghiras_themes_name_check',$def$CHECK (((char_length(name) >= 1) AND (char_length(name) <= 100)))$def$),
 ('ghiras_themes','ghiras_themes_pkey',$def$PRIMARY KEY (id)$def$),
 ('ghiras_admin_members','ghiras_admin_members_user_id_fkey',$def$FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE$def$),
 ('ghiras_daily_targets','ghiras_daily_targets_plan_id_user_id_fkey',$def$FOREIGN KEY (plan_id, user_id) REFERENCES ghiras_plans(id, user_id) ON DELETE CASCADE$def$),
 ('ghiras_daily_targets','ghiras_daily_targets_user_id_fkey',$def$FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE$def$),
 ('ghiras_events','ghiras_events_plan_id_user_id_fkey',$def$FOREIGN KEY (plan_id, user_id) REFERENCES ghiras_plans(id, user_id) ON DELETE CASCADE$def$),
 ('ghiras_events','ghiras_events_user_id_fkey',$def$FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE$def$),
 ('ghiras_plans','ghiras_plans_library_id_fkey',$def$FOREIGN KEY (library_id) REFERENCES ghiras_library(id)$def$),
 ('ghiras_plans','ghiras_plans_user_id_fkey',$def$FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE$def$),
 ('ghiras_preferences','ghiras_preferences_user_id_fkey',$def$FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE$def$)
), expected_columns(tbl,col,datatype,required) as (values
 ('ghiras_admin_members','user_id','uuid',true),
 ('ghiras_campaigns','id','uuid',true),
 ('ghiras_campaigns','title','text',true),
 ('ghiras_campaigns','description','text',false),
 ('ghiras_campaigns','starts_at','timestamp with time zone',true),
 ('ghiras_campaigns','ends_at','timestamp with time zone',true),
 ('ghiras_campaigns','goal','bigint',true),
 ('ghiras_campaigns','published','boolean',true),
 ('ghiras_community_snapshot','id','boolean',true),
 ('ghiras_community_snapshot','total_count','bigint',true),
 ('ghiras_community_snapshot','participants','bigint',true),
 ('ghiras_community_snapshot','updated_at','timestamp with time zone',true),
 ('ghiras_daily_targets','user_id','uuid',true),
 ('ghiras_daily_targets','plan_id','uuid',true),
 ('ghiras_daily_targets','local_day','date',true),
 ('ghiras_daily_targets','target','integer',true),
 ('ghiras_events','id','uuid',true),
 ('ghiras_events','user_id','uuid',true),
 ('ghiras_events','plan_id','uuid',true),
 ('ghiras_events','local_day','date',true),
 ('ghiras_events','source','text',true),
 ('ghiras_events','count_delta','integer',true),
 ('ghiras_events','community_eligible','boolean',true),
 ('ghiras_events','analytics_eligible','boolean',true),
 ('ghiras_events','received_at','timestamp with time zone',true),
 ('ghiras_library','id','uuid',true),
 ('ghiras_library','arabic_text','text',true),
 ('ghiras_library','meaning','text',false),
 ('ghiras_library','source_reference','text',false),
 ('ghiras_library','prescribed_count','integer',false),
 ('ghiras_library','published','boolean',true),
 ('ghiras_plans','id','uuid',true),
 ('ghiras_plans','user_id','uuid',true),
 ('ghiras_plans','library_id','uuid',false),
 ('ghiras_plans','arabic_text','text',true),
 ('ghiras_plans','plant','text',true),
 ('ghiras_plans','start_count','integer',true),
 ('ghiras_plans','current_target','integer',true),
 ('ghiras_plans','step_days','integer',true),
 ('ghiras_plans','step_count','integer',true),
 ('ghiras_plans','final_target','integer',true),
 ('ghiras_plans','mode','text',true),
 ('ghiras_plans','start_date','date',true),
 ('ghiras_plans','next_review','date',false),
 ('ghiras_plans','paused','boolean',true),
 ('ghiras_plans','archived','boolean',true),
 ('ghiras_preferences','user_id','uuid',true),
 ('ghiras_preferences','community_opt_in','boolean',true),
 ('ghiras_preferences','analytics_opt_in','boolean',true),
 ('ghiras_preferences','timezone','text',true),
 ('ghiras_preferences','created_at','timestamp with time zone',true),
 ('ghiras_themes','id','uuid',true),
 ('ghiras_themes','name','text',true),
 ('ghiras_themes','configuration','jsonb',true),
 ('ghiras_themes','starts_at','timestamp with time zone',false),
 ('ghiras_themes','ends_at','timestamp with time zone',false),
 ('ghiras_themes','priority','integer',true),
 ('ghiras_themes','published','boolean',true),
 ('ghiras_themes','updated_at','timestamp with time zone',true)
), actual_columns as (
 select c.relname::text as tbl,a.attname::text as col,format_type(a.atttypid,a.atttypmod) as datatype,a.attnotnull as required
 from pg_catalog.pg_class c join pg_catalog.pg_attribute a on a.attrelid=c.oid
 where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and c.relname ~ '^ghiras_'
 and a.attnum>0 and not a.attisdropped
), actual_constraints as (
 select c.relname::text as rel,k.conname::text as con,pg_get_constraintdef(k.oid) as definition
 from pg_catalog.pg_constraint k join pg_catalog.pg_class c on c.oid=k.conrelid
 where c.relnamespace='public'::regnamespace and c.relname ~ '^ghiras_'
 and k.contype in ('p','u','c','f','x')
)
select coalesce(a.tablename,e.tablename) as relation,coalesce(a.policyname,e.policyname) as object_name,
       to_jsonb(e) as expected,to_jsonb(a) as actual
from expected e full join actual a using(tablename,policyname)
where to_jsonb(a) is distinct from to_jsonb(e)
union all
select rel,con,to_jsonb(b.definition),to_jsonb(k.definition)
from baseline b full join actual_constraints k using(rel,con)
where b.definition is distinct from k.definition
 -- PostgreSQL 18 flattens the nested AND in this particular CHECK.
 and not (con='ghiras_events_count_delta_check' and b.definition is not null and k.definition is not null
          and k.definition=$def$CHECK (((count_delta >= '-100000'::integer) AND (count_delta <= 100000) AND (count_delta <> 0)))$def$)
union all
select c.relname::text,'review table protection or ownership',null,null
from pg_catalog.pg_class c
where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and c.relname ~ '^ghiras_'
 and (not c.relrowsecurity or not pg_has_role(c.relowner,'USAGE')
      or (c.relforcerowsecurity and not exists(select from pg_roles where rolname=current_user and (rolsuper or rolbypassrls))))
union all
select c.relname::text,'review trigger: '||g.tgname,null,null
from pg_catalog.pg_trigger g join pg_catalog.pg_class c on c.oid=g.tgrelid
where c.relnamespace='public'::regnamespace and c.relname ~ '^ghiras_' and not g.tgisinternal
union all
select tbl,col,to_jsonb(b),to_jsonb(k)
from expected_columns b full join actual_columns k using(tbl,col)
where to_jsonb(b) is distinct from to_jsonb(k)
union all
select c.relname::text,'review permissions: '||v.role_name,null,null
from pg_catalog.pg_class c cross join (values ('anon'),('authenticated')) v(role_name)
where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and c.relname ~ '^ghiras_'
 and (exists(select from pg_roles where rolname=v.role_name and (rolsuper or rolbypassrls))
  or has_table_privilege(v.role_name,c.oid,'DELETE,TRUNCATE,TRIGGER,REFERENCES')
  or has_any_column_privilege(v.role_name,c.oid,'REFERENCES')
  or ((v.role_name='anon' or c.relname not in ('ghiras_plans','ghiras_preferences'))
      and has_any_column_privilege(v.role_name,c.oid,'INSERT,UPDATE'))
  or ((c.relname='ghiras_admin_members' or (v.role_name='anon' and c.relname in
       ('ghiras_events','ghiras_daily_targets','ghiras_plans','ghiras_preferences')))
      and has_any_column_privilege(v.role_name,c.oid,'SELECT')))
union all
select 'public',p.proname::text,null,null from pg_catalog.pg_proc p
where p.pronamespace='public'::regnamespace and p.proname ~ '^ghiras_'
union all
select c.relname::text,'missing required grants: '||v.role_name,null,null
from pg_catalog.pg_class c cross join (values ('anon'),('authenticated')) v(role_name)
where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname ~ '^ghiras_'
 and (((c.relname in ('ghiras_campaigns','ghiras_library','ghiras_themes','ghiras_community_snapshot')
        or (v.role_name='authenticated' and c.relname<>'ghiras_admin_members'))
       and not has_table_privilege(v.role_name,c.oid,'SELECT'))
      or (v.role_name='authenticated' and c.relname in ('ghiras_plans','ghiras_preferences')
          and not (has_table_privilege(v.role_name,c.oid,'UPDATE') and has_table_privilege(v.role_name,c.oid,'INSERT'))));
