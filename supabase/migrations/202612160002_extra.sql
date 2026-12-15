begin;
create table public.ghiras_extra_library (
 id uuid primary key default gen_random_uuid(),
 arabic_text text not null check(length(trim(arabic_text)) between 1 and 500),
 goal integer not null check(goal between 1 and 1000000),
 published boolean not null default false
);
insert into public.ghiras_extra_library(arabic_text,goal,published) values
 ('سبحان الله وبحمده',10,true),('لا إله إلا الله',15,true),
 ('لا حول ولا قوة إلا بالله',10,true),('أستغفر الله وأتوب إليه',20,true);

create table public.ghiras_extra_days (
 user_id uuid references auth.users on delete cascade,
 local_day date, item_id uuid not null references public.ghiras_extra_library,
 arabic_text text not null, goal integer not null, cycle integer not null,
 primary key(user_id,local_day), unique(user_id,cycle,item_id)
);
create table public.ghiras_extra_counts (
 user_id uuid, local_day date, device_id uuid,
 qty integer not null check(qty>=0), revision bigint not null check(revision>=qty and revision>0),
 primary key(user_id,local_day,device_id),
 foreign key(user_id,local_day) references public.ghiras_extra_days on delete cascade
);
alter table public.ghiras_extra_library enable row level security;
alter table public.ghiras_extra_days enable row level security;
alter table public.ghiras_extra_counts enable row level security;
revoke all on public.ghiras_extra_library,public.ghiras_extra_days,public.ghiras_extra_counts from public,anon,authenticated;
grant select on public.ghiras_extra_library to anon,authenticated;
grant insert(arabic_text,goal,published),update(arabic_text,goal,published) on public.ghiras_extra_library to authenticated;
grant select on public.ghiras_extra_days,public.ghiras_extra_counts to authenticated;
create policy published_extra on public.ghiras_extra_library for select using(published);
create policy manage_extra on public.ghiras_extra_library for all to authenticated
 using(public.ghiras_is_admin()) with check(public.ghiras_is_admin());
create policy own_days on public.ghiras_extra_days for select to authenticated using(user_id=(select auth.uid()));
create policy own_counts on public.ghiras_extra_counts for select to authenticated using(user_id=(select auth.uid()));

-- Only the server selects the next entry. Each device replaces its own subtotal
-- using increasing revisions, so retries and delayed writes cannot double it.
create function public.ghiras_extra_sync(device uuid, local_today date, updates jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); n integer; chosen public.ghiras_extra_library; r record;
begin
 if u is null or device is null or local_today is null or abs(local_today-current_date)>1
 or jsonb_typeof(updates) is distinct from 'array' then raise exception 'invalid request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 if not exists(select from public.ghiras_extra_days where user_id=u and local_day=local_today)
 and (select bool_and(t.target is not null and coalesce(e.qty,0)>=t.target)
 from public.ghiras_plans p
 left join public.ghiras_daily_targets t on t.user_id=u and t.plan_id=p.id and t.local_day=local_today
 left join (select plan_id,sum(count_delta) qty from public.ghiras_events
 where user_id=u and local_day=local_today group by plan_id) e on e.plan_id=p.id
 where p.user_id=u and p.start_date<=local_today and (not p.archived or p.archived_on>local_today))
 then
   select coalesce(max(cycle),1) into n from public.ghiras_extra_days where user_id=u;
   for attempt in 1..2 loop
     select l.* into chosen from public.ghiras_extra_library l where l.published
      and not exists(select from public.ghiras_extra_days d where d.user_id=u and d.cycle=n and d.item_id=l.id)
      order by l.id limit 1;
     if found then
       insert into public.ghiras_extra_days values(u,local_today,chosen.id,chosen.arabic_text,chosen.goal,n);
       exit;
     end if;
     n:=n+1;
   end loop;
 end if;
 for r in select * from jsonb_to_recordset(updates) as x(day date,item uuid,qty integer,revision bigint) loop
   if not exists(select from public.ghiras_extra_days where user_id=u and local_day=r.day and item_id=r.item)
    then raise exception 'unknown assignment'; end if;
   insert into public.ghiras_extra_counts as c values(u,r.day,device,r.qty,r.revision)
    on conflict(user_id,local_day,device_id) do update set qty=excluded.qty,revision=excluded.revision
    where c.revision<excluded.revision;
 end loop;
 return (select coalesce(jsonb_agg(to_jsonb(h)),'[]'::jsonb) from (
   select d.local_day as day,d.item_id as item,d.arabic_text as text,d.goal,d.cycle,
    coalesce(sum(c.qty) filter(where c.device_id<>device),0) as others,
    coalesce(max(c.qty) filter(where c.device_id=device),0) as qty,
    coalesce(max(c.revision) filter(where c.device_id=device),0) as revision
   from public.ghiras_extra_days d left join public.ghiras_extra_counts c using(user_id,local_day)
   where d.user_id=u group by d.user_id,d.local_day
 ) h);
end $$;
revoke all on function public.ghiras_extra_sync(uuid,date,jsonb) from public,anon;
grant execute on function public.ghiras_extra_sync(uuid,date,jsonb) to authenticated;
commit;
