-- Private beta: pseudonymous, consent-gated 30-day summaries.
-- No email, names, raw user IDs or individual event records are exposed.
begin;
alter policy submit_feedback on public.ghiras_feedback with check ((select auth.uid()) is not null);
create or replace function public.ghiras_report() returns jsonb language plpgsql stable security definer set search_path='' as $$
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
 where coalesce(taps,0)+coalesce(manual,0)>0 group by user_id
 ), distinct_days as (
 select distinct user_id,local_day from days where coalesce(taps,0)+coalesce(manual,0)>0
 ), runs as (
 select user_id,local_day,local_day-(row_number() over(partition by user_id order by local_day))::int as grp
 from distinct_days
 ), streaks as (
 select user_id,count(*) as streak from runs group by user_id,grp
 having max(local_day)>=current_date-1
 ), member_counts as (
 select d.user_id,coalesce(sum(d.taps),0) as counter,coalesce(sum(d.manual),0) as manual
 from days d group by d.user_id
 ), members as (
 select substr(md5('ghiras-report:'||p.user_id::text),1,16) as code,
 m.counter,m.manual,p.active_days,coalesce(s.streak,0) as streak
 from people p join member_counts m using(user_id)
 left join streaks s using(user_id)
 order by code limit 500
 )
 select jsonb_build_object(
 'users',(select count(*) from public.ghiras_preferences),
 'participants',(select count(*) from people),
 'regular_percent',(select round(100.0*count(*) filter(where active_days>=7)/nullif(count(*),0),1) from people),
 'completed_percent',round(100.0*count(*) filter(where coalesce(taps,0)+coalesce(manual,0)>=target)/nullif(count(target),0),1),
 'counter',coalesce(sum(taps),0),'manual',coalesce(sum(manual),0),
 'community',public.ghiras_totals()->'total',
 'individuals',(select coalesce(jsonb_agg(to_jsonb(m) order by m.code),'[]'::jsonb) from members m)) from days);
end $$;
revoke all on function public.ghiras_report() from public,anon;
grant execute on function public.ghiras_report() to authenticated;
commit;
