-- Additive: all existing plans, targets, ledger events and garden state remain.
-- A completion is a private manual contribution; the existing ledger remains
-- canonical for daily targets, annual growth, reports and streaks.
begin;
alter table public.ghiras_events add column completion_id uuid;
alter table public.ghiras_events add constraint ghiras_completion_private_check
 check (completion_id is null or (source='manual' and not community_eligible and campaign_id is null));
create index ghiras_events_completion_idx
 on public.ghiras_events(user_id,plan_id,local_day,completion_id)
 where completion_id is not null;

-- Includes successful no-ops, so retrying an old request after an undo cannot
-- quietly complete the goal again. No client has direct access to this table.
create table ghiras_private.completion_requests(
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 plan_id uuid not null,
 local_day date not null,
 action text not null check(action in ('complete','complete_undo')),
 undo_id uuid,
 check ((action='complete')=(undo_id is null)),
 foreign key(plan_id,user_id) references public.ghiras_plans(id,user_id) on delete cascade
);
alter table ghiras_private.completion_requests enable row level security;
revoke all on ghiras_private.completion_requests from public,anon,authenticated;
create index completion_requests_owner_idx on ghiras_private.completion_requests(user_id,plan_id,local_day);

-- Only the existing authenticated submission gateway invokes this private
-- helper. It repeats ownership and idempotency checks; it is not API-exposed.
create function ghiras_private.apply_goal_completion(j jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); eid uuid:=(j->>'id')::uuid; pid uuid:=(j->>'plan')::uuid;
 d date:=(j->>'day')::date; act text:=j->>'source'; undo uuid:=(j->>'undo')::uuid;
 p public.ghiras_plans; old_req ghiras_private.completion_requests;
 prior public.ghiras_events; goal integer; anchor_day date; days_done int; n bigint;
 chunk int; analytics boolean;
begin
 if u is null or eid is null or pid is null or d is null
    or act is null or act not in ('complete','complete_undo')
    or (act='complete') is distinct from (undo is null) then
  raise exception 'invalid completion';
 end if;
 -- Same transaction lock as ordinary counter/manual submissions.
 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 select * into p from public.ghiras_plans where id=pid and user_id=u for share;
 if not found or d<p.start_date or d>current_date+1 then raise exception 'invalid plan or day'; end if;
 select * into old_req from ghiras_private.completion_requests where id=eid;
 if found then
  if (old_req.user_id,old_req.plan_id,old_req.local_day,old_req.action,old_req.undo_id)
   is distinct from (u,pid,d,act,undo) then raise exception 'completion identity conflict'; end if;
  return;
 end if;
 if act='complete_undo' then
  if not exists(select 1 from ghiras_private.completion_requests
    where id=undo and user_id=u and plan_id=pid and local_day=d and action='complete')
  then raise exception 'invalid completion reversal'; end if;
 else
  -- Match the target derivation of ghiras_submit, including a previously
  -- frozen target, fixed/paused plans, calendar and adaptive progression.
  select target into goal from public.ghiras_daily_targets where user_id=u and plan_id=pid and local_day=d;
  if not found then
   anchor_day:=coalesce(p.step_anchor,p.start_date);
   goal:=p.current_target;
   if not p.paused and p.mode<>'fixed' and d>=anchor_day then
    if p.mode='calendar' then days_done:=d-anchor_day;
    else
     select count(*) into days_done from (
       select e.local_day from public.ghiras_events e
       join public.ghiras_daily_targets dt using(plan_id,local_day)
       where e.user_id=u and e.plan_id=pid and e.local_day>=anchor_day and e.local_day<d
       group by e.local_day,dt.target having sum(e.count_delta)>=dt.target
     ) completed;
    end if;
    goal:=least(p.final_target,p.start_count+(days_done/p.step_days)::bigint*p.step_count);
   end if;
   insert into public.ghiras_daily_targets(user_id,plan_id,local_day,target)
    values(u,pid,d,goal) on conflict do nothing;
   select target into goal from public.ghiras_daily_targets where user_id=u and plan_id=pid and local_day=d;
  end if;
 end if;
 insert into ghiras_private.completion_requests(id,user_id,plan_id,local_day,action,undo_id)
  values(eid,u,pid,d,act,undo);
 if act='complete' then
  select greatest(0,goal-coalesce(sum(count_delta),0)) into n
   from public.ghiras_events where user_id=u and plan_id=pid and local_day=d;
  select coalesce(analytics_opt_in and (j->>'analytics')::boolean,false) into analytics
   from public.ghiras_preferences where user_id=u;
  -- Existing ledger limits each event to 100,000. One logical completion
  -- still gets a single request UUID, even when it needs several chunks.
  while n>0 loop
   chunk:=least(n,100000);
   insert into public.ghiras_events(id,user_id,plan_id,local_day,source,count_delta,community_eligible,analytics_eligible,completion_id)
    values(gen_random_uuid(),u,pid,d,'manual',chunk,false,coalesce(analytics,false),eid);
   n:=n-chunk;
  end loop;
 else
  for prior in select e.* from public.ghiras_events e where e.user_id=u and e.plan_id=pid and e.local_day=d
   and e.completion_id=undo and e.count_delta>0
   and not exists(select 1 from public.ghiras_events r where r.reversal_of=e.id)
  loop
   insert into public.ghiras_events(id,user_id,plan_id,local_day,source,count_delta,community_eligible,analytics_eligible,reversal_of,completion_id)
    values(gen_random_uuid(),u,pid,d,'manual',-prior.count_delta,false,prior.analytics_eligible,prior.id,undo);
  end loop;
 end if;
end $$;
revoke all on function ghiras_private.apply_goal_completion(jsonb) from public,anon,authenticated;

-- Keep the exact existing submission API and its previous validation. Route
-- completion intents to the helper and isolate ordinary manual corrections
-- from the amounts recorded by the separate, reversible completion button.
create or replace function ghiras_private.ghiras_submit(batch jsonb) returns void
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
  if src in ('complete','complete_undo') then
   perform ghiras_private.apply_goal_completion(j);
   continue;
  end if;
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
    where plan_id=pid and local_day=d and source='manual' and completion_id is null;
   if current_total+n<0 then raise exception 'invalid correction'; end if;
   -- A correction can only reduce the authorized portion for this plan/day.
   if n<0 then analytics:=exists(select from public.ghiras_events where plan_id=pid
    and local_day=d and source='manual' and completion_id is null and analytics_eligible); end if;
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
commit;
