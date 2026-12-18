begin;
-- Separate annual settings; garden records/ledger and existing policies are unchanged.
create function ghiras_private.valid_annual_policy(p jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare r record; v jsonb; j int; n numeric; previous numeric; duration int; loss int;
begin
 if jsonb_typeof(p) is distinct from 'object' or (select count(*) from jsonb_object_keys(p))<>8 or p->>'version' is distinct from '1' or jsonb_typeof(p->'version') is distinct from 'number' or jsonb_typeof(p->'protectMature') is distinct from 'boolean' then return false; end if;
 for r in select * from (values ('duration',7,3650),('annualSeeds',0,100),('orchardSize',1,6)) t(k,mn,mx) loop
  if jsonb_typeof(p->r.k) is distinct from 'number' then return false; end if;
  n:=(p->>r.k)::numeric;
  if n<>trunc(n) or n<r.mn or n>r.mx then return false; end if;
 end loop;
 duration:=(p->>'duration')::int;
 if jsonb_typeof(p->'decay') is distinct from 'array' or jsonb_array_length(p->'decay')<>4 then return false; end if;
 loss:=(p->'decay'->>3)::int;
 for r in select * from (values ('stages',6,duration-1),('decay',4,3650),('warnings',5,loss-1)) t(k,sz,mx) loop
  v:=p->r.k;previous:=null;
  if jsonb_typeof(v) is distinct from 'array' or jsonb_array_length(v)<>r.sz then return false;end if;
  for j in 0..r.sz-1 loop
   if jsonb_typeof(v->j) is distinct from 'number' then return false;end if;
   n:=(v->>j)::numeric;
   if n<>trunc(n) or n<1 or n>r.mx or (previous is not null and n<=previous) then return false;end if;
   previous:=n;
  end loop;
 end loop;
 return true;
 exception when others then return false;
end $$;
revoke all on function ghiras_private.valid_annual_policy(jsonb) from public,anon,authenticated;
grant execute on function ghiras_private.valid_annual_policy(jsonb) to authenticated;
create table public.ghiras_annual_policy(id smallint primary key check(id=1),configuration jsonb not null check(ghiras_private.valid_annual_policy(configuration)),revision bigint not null default 1 check(revision>0),updated_at timestamptz not null default now());
alter table public.ghiras_annual_policy enable row level security;
revoke all on public.ghiras_annual_policy from public,anon,authenticated;
grant select on public.ghiras_annual_policy to anon,authenticated;
grant update(configuration,revision,updated_at) on public.ghiras_annual_policy to authenticated;
create policy read_annual_policy on public.ghiras_annual_policy for select to anon,authenticated using(true);
create policy admin_annual_policy on public.ghiras_annual_policy for update to authenticated using((select ghiras_private.ghiras_is_admin())) with check((select ghiras_private.ghiras_is_admin()));
insert into public.ghiras_annual_policy(id,configuration) values(1,'{"version":1,"duration":365,"stages":[7,30,60,90,180,270],"protectMature":true,"annualSeeds":1,"decay":[1,3,21,30],"warnings":[7,14,21,28,29],"orchardSize":6}'::jsonb);
commit;
