-- Additive; existing dhikr, garden JSON and reward balances are untouched.
begin;
create function ghiras_private.basic_dhikr_key(t text) returns text
language sql immutable strict set search_path='' as $$
 select regexp_replace(
   regexp_replace(translate(lower(normalize(t,NFKC)), 'أإآٱى','ااااي'),
     U&'[\0610-\061a\0640\064b-\065f\0670\06d6-\06ed\200b-\200f\202a-\202e\2060-\2069]', '', 'g'),
   '[[:space:]،؛؟!.,:;?…—–_"''(){}\[\]/\\-]+', '', 'g')
$$;
revoke all on function ghiras_private.basic_dhikr_key(text) from public,anon,authenticated;
create table public.ghiras_basic_plant_claims (
 user_id uuid not null references auth.users(id) on delete cascade,
 dhikr_key text not null check(length(dhikr_key)>0),
 plan_id uuid not null,
 plant_id text not null,
 claimed_at timestamptz not null default now(),
 primary key(user_id,dhikr_key),unique(user_id,plan_id),unique(user_id,plant_id)
);
alter table public.ghiras_basic_plant_claims enable row level security;
revoke all on public.ghiras_basic_plant_claims from public,anon,authenticated;
grant select on public.ghiras_basic_plant_claims to authenticated;
create policy own_basic_claims on public.ghiras_basic_plant_claims for select to authenticated
 using ((select auth.uid())=user_id);
-- Backfill first historical claim. Existing duplicate legacy specimens remain
-- untouched, and are not granted a second entitlement.
insert into public.ghiras_basic_plant_claims(user_id,dhikr_key,plan_id,plant_id)
select g.user_id,ghiras_private.basic_dhikr_key(p.arabic_text),p.id,j->>'id'
from public.ghiras_garden_care g
cross join lateral jsonb_array_elements(coalesce(g.state->'plants','[]'::jsonb)) j
join public.ghiras_plans p on p.user_id=g.user_id and p.id::text=j->>'planId'
where length(ghiras_private.basic_dhikr_key(p.arabic_text))>0 and coalesce(j->>'id','')<>''
order by j->>'planted',j->>'id'
on conflict do nothing;
create function ghiras_private.guard_basic_plan_text() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if ghiras_private.basic_dhikr_key(new.arabic_text) is distinct from ghiras_private.basic_dhikr_key(old.arabic_text)
 and exists(select 1 from public.ghiras_basic_plant_claims c where c.user_id=old.user_id and c.plan_id=old.id)
 then raise exception 'claimed_dhikr_text_locked'; end if;
 return new;
end $$;
revoke all on function ghiras_private.guard_basic_plan_text() from public,anon,authenticated;
create trigger ghiras_claimed_plan_text before update of arabic_text on public.ghiras_plans
 for each row execute function ghiras_private.guard_basic_plan_text();
create function ghiras_private.guard_basic_plants() returns trigger
language plpgsql security definer set search_path='' as $$
declare prev jsonb := '[]'::jsonb; curr jsonb; item jsonb; prior jsonb; earlier jsonb;
        pid uuid; k text; src text; claim public.ghiras_basic_plant_claims%rowtype;
begin
 if tg_op='UPDATE' then prev:=coalesce(old.state->'plants','[]'::jsonb); end if;
 curr:=coalesce(new.state->'plants','[]'::jsonb);
 if jsonb_typeof(curr)<>'array' then raise exception 'invalid_plant_list'; end if;
 if exists(select 1 from jsonb_array_elements(curr) j group by j->>'id' having count(*)>1)
 or exists(select 1 from jsonb_array_elements(curr) j where coalesce(j->>'id','')='') then
   raise exception 'invalid_plant_ids';
 end if;
 -- Never drop an existing plant, alter an established link, or reset an
 -- already spent renewal marker. Lost plants stay in the record.
 for earlier in select value from jsonb_array_elements(prev) loop
   select j into item from jsonb_array_elements(curr) j where j->>'id'=earlier->>'id';
   if not found or (earlier->>'planId' is not null and item->>'planId' is distinct from earlier->>'planId')
     or (earlier->>'renewedOn' is not null and item->>'renewedOn' is distinct from earlier->>'renewedOn')
     or (earlier->>'completedOn' is not null and item->>'completedOn' is distinct from earlier->>'completedOn')
     or (earlier->>'lostOn' is not null and item->>'lostOn' is distinct from earlier->>'lostOn')
     or item->>'species' is distinct from earlier->>'species' or item->>'planted' is distinct from earlier->>'planted'
     or (earlier->>'source' is not null and earlier->>'source' <> 'legacy' and item->>'source' is distinct from earlier->>'source')
   then raise exception 'existing_plant_must_be_preserved'; end if;
 end loop;
 for item in select value from jsonb_array_elements(curr) loop
   if item->>'planId' is null then
     if item->>'source' in ('basic','renewal','linked-existing','replacement') then raise exception 'plant_link_required'; end if;
     continue;
   end if;
   if item->>'source'='reward' then raise exception 'reward_plant_must_be_independent'; end if;
   if exists(select 1 from jsonb_array_elements(prev) j where j->>'id'=item->>'id' and j->>'planId'=item->>'planId') then continue; end if;
   pid:=(item->>'planId')::uuid;
   select ghiras_private.basic_dhikr_key(p.arabic_text) into k
     from public.ghiras_plans p where p.user_id=new.user_id and p.id=pid and not p.archived for update;
   if not found or coalesce(k,'')='' then raise exception 'invalid_owned_dhikr'; end if;
   if item->>'dhikrKey' is not null and item->>'dhikrKey'<>k then raise exception 'invalid_dhikr_identity'; end if;
   select * into claim from public.ghiras_basic_plant_claims c
     where c.user_id=new.user_id and (c.dhikr_key=k or c.plan_id=pid) limit 1;
   src:=coalesce(item->>'source','basic');
   if src in ('basic','linked-existing') then
     if found then raise exception 'basic_plant_already_used'; end if;
     if src='basic' and item->>'species' in ('blueRose','cherry','goldPalm') then raise exception 'rare_plant_requires_reward'; end if;
     insert into public.ghiras_basic_plant_claims(user_id,dhikr_key,plan_id,plant_id)
       values(new.user_id,k,pid,item->>'id');
   elsif src in ('renewal','replacement') then
     if claim.plan_id is distinct from pid or claim.dhikr_key is distinct from k then raise exception 'basic_plant_claim_required'; end if;
     if exists(select 1 from jsonb_array_elements(curr) j where j->>'planId'=pid::text and j->>'id'<>item->>'id'
       and j->>'lostOn' is null and j->>'completedOn' is null and coalesce(j#>>'{annual,companion}','false')<>'true') then raise exception 'active_plant_already_exists'; end if;
     select j into prior from jsonb_array_elements(prev) j where j->>'planId'=pid::text
       and coalesce(j#>>'{annual,companion}','false')<>'true' order by j->>'planted' desc, j#>>'{annual,number}' desc limit 1;
     if not found then raise exception 'previous_plant_required'; end if;
     select j into earlier from jsonb_array_elements(curr) j where j->>'id'=prior->>'id';
     if src='renewal' then
       if item->>'species' in ('blueRose','cherry','goldPalm') or prior->>'renewedOn' is not null
          or earlier->>'completedOn' is null or earlier->>'renewedOn' is distinct from item->>'planted'
          or (earlier->>'completedOn')::date >= (item->>'planted')::date
          or (earlier->>'completedOn')::date - (prior->>'planted')::date + 1 < coalesce((prior#>>'{annual,rules,duration}')::int,365)
       then raise exception 'annual_renewal_unavailable'; end if;
     elsif earlier->>'lostOn' is null then raise exception 'replacement_requires_loss'; end if;
   else raise exception 'invalid_linked_plant_source'; end if;
 end loop;
 return new;
end $$;
revoke all on function ghiras_private.guard_basic_plants() from public,anon,authenticated;
create trigger ghiras_basic_plants_guard before insert or update of state on public.ghiras_garden_care
 for each row execute function ghiras_private.guard_basic_plants();
commit;
