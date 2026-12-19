begin;
create function ghiras_private.valid_reward_policy(p jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare r record; v jsonb; j integer; n numeric; prev numeric;
begin
 if jsonb_typeof(p) is distinct from 'object' or p->>'version' is distinct from '1' or (select count(*) from jsonb_object_keys(p)) <> 19 then return false; end if;
 for r in select * from (values ('boxAt',3,1,100000000,'strict'),
('boxSeeds',3,0,100,''),
('streakAt',7,1,3650,'strict'),
('streakSeeds',7,0,100,''),
('wishAt',3,1,100000000,'strict'),
('wishSeeds',3,1,100,''),
('growAt',4,1,100000000,'strict'),
('growDays',4,0,3650,'nondecreasing'),
('decay',4,1,3650,'strict'),
('warnings',5,1,3649,'strict'),
('starterSeeds',6,0,100,''),
('dailySeeds',0,0,100,''),
('harvestSeeds',0,0,100,''),
('fertilizerBoost',0,0,100000,''),
('harvestInterval',0,1,3650,''),
('expansionCost',0,1,100,''),
('vacationDays',0,1,365,''),
('vacationCooldown',0,1,3650,'')) t(k,sz,mn,mx,ord) loop
 v:=p->r.k; prev:=null;
 if r.sz>0 then
 if jsonb_typeof(v) is distinct from 'array' or jsonb_array_length(v)<>r.sz then return false; end if;
 else v:=jsonb_build_array(v); end if;
 for j in 0..greatest(r.sz-1,0) loop
 if jsonb_typeof(v->j) is distinct from 'number' then return false; end if;
 n:=(v->>j)::numeric;
 if n<>trunc(n) or n<r.mn or n>r.mx or (prev is not null and ((r.ord='strict' and n<=prev) or (r.ord='nondecreasing' and n<prev))) then return false; end if;
 prev:=n;
 end loop;
 end loop;
 return (p->'warnings'->>4)::int < (p->'decay'->>3)::int and (p->>'vacationDays')::int <= (p->>'vacationCooldown')::int;
 exception when others then return false;
end $$;
revoke all on function ghiras_private.valid_reward_policy(jsonb) from public,anon,authenticated;
grant execute on function ghiras_private.valid_reward_policy(jsonb) to authenticated;
create table public.ghiras_reward_policy(id smallint primary key check(id=1),configuration jsonb not null check(ghiras_private.valid_reward_policy(configuration)),revision bigint not null default 1 check(revision>0),updated_at timestamptz not null default now());
alter table public.ghiras_reward_policy enable row level security;
revoke all on public.ghiras_reward_policy from public,anon,authenticated;
grant select on public.ghiras_reward_policy to anon,authenticated;
grant update(configuration,revision,updated_at) on public.ghiras_reward_policy to authenticated;
create policy read_policy on public.ghiras_reward_policy for select to anon,authenticated using(true);
create policy admin_policy on public.ghiras_reward_policy for update to authenticated using((select ghiras_private.ghiras_is_admin())) with check((select ghiras_private.ghiras_is_admin()));
insert into public.ghiras_reward_policy(id,configuration) values(1,'{"version":1,"boxAt":[500,1000,5000],"boxSeeds":[1,2,3],"streakAt":[7,15,30,60,90,180,365],"streakSeeds":[1,1,2,2,3,4,5],"wishAt":[750,1500,3500],"wishSeeds":[1,1,1],"growAt":[10,30,80,200],"growDays":[0,0,0,0],"decay":[2,7,21,30],"warnings":[7,14,21,27,29],"dailySeeds":1,"harvestSeeds":1,"fertilizerBoost":10,"harvestInterval":7,"expansionCost":3,"vacationDays":14,"vacationCooldown":30,"starterSeeds":[2,1,1,1,1,1]}'::jsonb);
commit;
