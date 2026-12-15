-- Apply once to lzezjvshyaulfvsvyvcn after reviewing the catalog diff.
begin;
set local lock_timeout = '5s';
-- Refuse a missing or unprotected baseline, even if the review was done earlier.
do $guard$
declare t text; r regclass;
begin
 foreach t in array array['admin_members','campaigns','community_snapshot','daily_targets',
                           'events','library','plans','preferences','themes'] loop
  r:=to_regclass('public.ghiras_'||t);
  if not exists(select from pg_class where oid=r and relkind='r' and relrowsecurity) then
   raise exception 'Missing table or disabled RLS: ghiras_%', t;
  end if;
 end loop;
 if exists (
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
          and not (has_table_privilege(v.role_name,c.oid,'UPDATE') and has_table_privilege(v.role_name,c.oid,'INSERT'))))
 ) then raise exception 'Baseline security mismatch: review supabase/check-baseline.sql'; end if;
end $guard$;
alter table public.ghiras_events
 add column reversal_of uuid unique references public.ghiras_events(id) on delete cascade,
 add column campaign_id uuid references public.ghiras_campaigns(id);
alter table public.ghiras_plans add column revision integer not null default 1,
 add column step_anchor date, add column archived_on date, add column visual_type text
 check (visual_type in ('tree','flower','water','sprout','palm'));
alter table public.ghiras_library add column virtue text;
create table public.ghiras_feedback (
 id uuid primary key default gen_random_uuid(), body text not null check(length(trim(body)) between 1 and 500),
 created_at timestamptz not null default now()
);
create table public.ghiras_costs (
 id uuid primary key default gen_random_uuid(), label text not null check(length(label) between 1 and 100),
 usd numeric(12,2) not null check(usd>=0), incurred date not null
);
alter table public.ghiras_feedback enable row level security;
alter table public.ghiras_costs enable row level security;
revoke all on public.ghiras_feedback, public.ghiras_costs from public, anon, authenticated;
grant insert(body) on public.ghiras_feedback to authenticated;
create policy submit_feedback on public.ghiras_feedback for insert to authenticated with check (auth.uid() is not null);

create function public.ghiras_is_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.ghiras_admin_members where user_id=auth.uid())
$$;
revoke all on function public.ghiras_is_admin() from public,anon;
grant execute on function public.ghiras_is_admin() to authenticated;
do $$
declare t text;
begin
 foreach t in array array['ghiras_library','ghiras_campaigns','ghiras_themes','ghiras_costs'] loop
  execute format('grant select, insert, update on public.%I to authenticated',t);
  execute format('create policy manage_content on public.%I for all to authenticated using (public.ghiras_is_admin()) with check (public.ghiras_is_admin())',t);
 end loop;
end $$;
grant select on public.ghiras_feedback to authenticated;
create policy read_feedback on public.ghiras_feedback for select to authenticated using(public.ghiras_is_admin());

-- Lock per account so concurrent submissions cannot overdraw manual totals.
create function public.ghiras_submit(batch jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); j jsonb; eid uuid; pid uuid; d date; src text; n int;
 undo uuid; campaign uuid; share boolean; analytics boolean; prefs public.ghiras_preferences;
 p public.ghiras_plans; prior public.ghiras_events; current_total bigint; goal integer; days_done integer; anchor_day date;
begin
 if u is null or jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch) not between 1 and 250 then raise exception 'invalid batch'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 select * into prefs from public.ghiras_preferences where user_id=u for share;
 for j in select value from jsonb_array_elements(batch) loop
  eid:=(j->>'id')::uuid; pid:=(j->>'plan')::uuid; d:=(j->>'day')::date;
  src:=j->>'source'; n:=(j->>'delta')::int; undo:=(j->>'undo')::uuid;
  select * into prior from public.ghiras_events where id=eid and user_id=u;
  if found then
   if (prior.plan_id,prior.local_day,prior.source,prior.count_delta,prior.reversal_of)
      is distinct from (pid,d,src,n,undo) then raise exception 'event identity conflict'; end if;
   continue;
  end if;
  select * into p from public.ghiras_plans where id=pid and user_id=u for share;
  if not found or d<p.start_date or d>current_date+1 then raise exception 'invalid plan or day'; end if;
  share:=coalesce(prefs.community_opt_in and (j->>'share')::boolean,false) and src='counter';
  analytics:=coalesce(prefs.analytics_opt_in and (j->>'analytics')::boolean,false);
  campaign:=null;
  if src='counter' then
   if n=1 and undo is null then
    if share then
     select id into campaign from public.ghiras_campaigns where id=(j->>'campaign')::uuid
      and published and starts_at<=now() and d between starts_at::date and ends_at::date;
    end if;
   elsif n=-1 and undo is not null then
    select * into prior from public.ghiras_events where id=undo and user_id=u and plan_id=pid
     and local_day=d and source='counter' and count_delta=1;
    if not found then raise exception 'invalid reversal'; end if;
    if exists(select from public.ghiras_events where reversal_of=undo) then continue; end if;
    share:=prior.community_eligible; analytics:=prior.analytics_eligible; campaign:=prior.campaign_id;
   else raise exception 'invalid counter'; end if;
  elsif src='manual' and undo is null then
   select coalesce(sum(count_delta),0) into current_total from public.ghiras_events
    where plan_id=pid and local_day=d and source='manual';
   if current_total+n<0 then raise exception 'invalid correction'; end if;
   -- A correction can only reduce the authorized portion for this plan/day.
   if n<0 then analytics:=exists(select from public.ghiras_events where plan_id=pid
    and local_day=d and source='manual' and analytics_eligible); end if;
  else raise exception 'invalid source'; end if;
  if not exists(select from public.ghiras_daily_targets where plan_id=pid and local_day=d) then
   anchor_day:=coalesce(p.step_anchor,p.start_date);
   goal:=p.current_target;
   if not p.paused and p.mode<>'fixed' and d>=anchor_day then
    if p.mode='calendar' then days_done:=d-anchor_day;
    else
     select count(*) into days_done from (
       select e.local_day from public.ghiras_events e
       join public.ghiras_daily_targets dt using(plan_id,local_day)
       where e.plan_id=pid and e.local_day>=anchor_day and e.local_day<d
       group by e.local_day,dt.target having sum(e.count_delta)>=dt.target
     ) completed;
    end if;
    goal:=least(p.final_target,p.start_count+(days_done/p.step_days)::bigint*p.step_count);
   end if;
   insert into public.ghiras_daily_targets(user_id,plan_id,local_day,target)
    values(u,pid,d,goal) on conflict do nothing;
  end if;
  insert into public.ghiras_events(id,user_id,plan_id,local_day,source,count_delta,community_eligible,analytics_eligible,reversal_of,campaign_id)
    values(eid,u,pid,d,src,n,share,analytics,undo,campaign);
 end loop;
end $$;
revoke all on function public.ghiras_submit(jsonb) from public,anon;
grant execute on function public.ghiras_submit(jsonb) to authenticated;

create function public.ghiras_totals() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('total',coalesce(sum(n),0),'campaigns',
 coalesce(jsonb_object_agg(campaign_id,n) filter(where campaign_id in (select id from public.ghiras_campaigns where published)),'{}'))
 from (select campaign_id,sum(count_delta) n from public.ghiras_events
 where community_eligible and source='counter' group by campaign_id) t
$$;
revoke all on function public.ghiras_totals() from public;
grant execute on function public.ghiras_totals() to authenticated,anon;

create function public.ghiras_report() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.ghiras_is_admin() then raise insufficient_privilege; end if;
 return (with days as (
 select e.user_id,e.local_day,e.plan_id,t.target,
 sum(e.count_delta) filter(where e.source='counter') as taps,
 greatest(0,sum(e.count_delta) filter(where e.source='manual')) as manual
 from public.ghiras_events e join public.ghiras_preferences p using(user_id)
 left join public.ghiras_daily_targets t using(user_id,local_day,plan_id)
 where e.analytics_eligible and p.analytics_opt_in and e.local_day between current_date-29 and current_date
 group by e.user_id,e.local_day,e.plan_id,t.target
 ), people as (
 select user_id,count(distinct local_day) as active_days from days
 where coalesce(taps,0)+coalesce(manual,0)>0 group by user_id)
 select jsonb_build_object(
 'users',(select count(*) from public.ghiras_preferences),
 'participants',(select count(*) from people),
 'regular_percent',(select round(100.0*count(*) filter(where active_days>=7)/nullif(count(*),0),1) from people),
 'completed_percent',round(100.0*count(*) filter(where coalesce(taps,0)+coalesce(manual,0)>=target)/nullif(count(target),0),1),
 'counter',coalesce(sum(taps),0),'manual',coalesce(sum(manual),0),
 'community',public.ghiras_totals()->'total') from days);
end $$;
revoke all on function public.ghiras_report() from public,anon;
grant execute on function public.ghiras_report() to authenticated;
commit;
