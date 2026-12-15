-- Apply once to lzezjvshyaulfvsvyvcn after reviewing the catalog diff.
begin;
set local lock_timeout = '5s';
-- Refuse a missing or unprotected baseline, even if the review was done earlier.
do $guard$
declare t text; r regclass; client text;
begin
 foreach t in array array['admin_members','campaigns','community_snapshot','daily_targets',
                           'events','library','plans','preferences','themes'] loop
  r:=to_regclass('public.ghiras_'||t);
  if not exists(select from pg_class where oid=r and relkind='r' and relrowsecurity) then
   raise exception 'Missing table or disabled RLS: ghiras_%', t;
  end if;
  foreach client in array array['anon','authenticated'] loop
   if exists(select from pg_roles where rolname=client and (rolsuper or rolbypassrls))
      or has_table_privilege(client,r,'DELETE,TRUNCATE,TRIGGER,REFERENCES')
      or ((client='anon' or t not in ('plans','preferences'))
          and has_any_column_privilege(client,r,'INSERT,UPDATE'))
      or ((t='admin_members' or (client='anon' and t in ('events','daily_targets','plans','preferences')))
          and has_any_column_privilege(client,r,'SELECT')) then
    raise exception 'Unexpected client privileges: % on ghiras_%',client,t;
   end if;
  end loop;
 end loop;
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
