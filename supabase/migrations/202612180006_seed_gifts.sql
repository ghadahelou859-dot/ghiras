begin;
-- A random share code, not email or profile lookup. No direct API access.
create table public.ghiras_seed_codes(
 user_id uuid primary key references auth.users(id) on delete cascade,
 code uuid not null unique default gen_random_uuid()
);
create table public.ghiras_seed_gifts(
 id uuid primary key,
 sender uuid not null references auth.users(id) on delete cascade,
 recipient uuid not null references auth.users(id) on delete cascade,
 species text not null check(species in ('olive','palm','orange','rose','jasmine','lavender','blueRose','cherry','goldPalm')),
 sent_at timestamptz not null default now(), claimed_at timestamptz,
 check(sender<>recipient)
);
create index ghiras_gifts_sender_idx on public.ghiras_seed_gifts(sender,sent_at desc);
create index ghiras_gifts_recipient_idx on public.ghiras_seed_gifts(recipient,sent_at desc);
alter table public.ghiras_seed_codes enable row level security;
alter table public.ghiras_seed_gifts enable row level security;
revoke all on public.ghiras_seed_codes,public.ghiras_seed_gifts from public,anon,authenticated;
create function ghiras_private.ghiras_seed_gift(action text,request_id uuid default null,friend_code uuid default null,kind text default null,expected bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); friend uuid; g public.ghiras_garden_care; gift public.ghiras_seed_gifts; n bigint; c uuid;
begin
 if u is null then raise exception 'authentication required'; end if;
 if action='list' then
  insert into public.ghiras_seed_codes(user_id) values(u) on conflict(user_id) do nothing;
  select code into c from public.ghiras_seed_codes where user_id=u;
  return jsonb_build_object('code',c,'gifts',(select coalesce(jsonb_agg(to_jsonb(h)),'[]'::jsonb) from
   (select id,species,sent_at,claimed_at,case when sender=u then 'sent' else 'received' end as direction
    from public.ghiras_seed_gifts where sender=u or recipient=u order by sent_at desc limit 100) h));
 end if;
 if action not in ('send','claim') or request_id is null then raise exception 'invalid request'; end if;
 select * into g from public.ghiras_garden_care where user_id=u for update;
 if not found then raise exception 'garden required'; end if;
 select * into gift from public.ghiras_seed_gifts where id=request_id for update;
 if action='send' then
  if found then
   if gift.sender=u and gift.species=kind then return jsonb_build_object('ok',true,'revision',g.revision); end if;
   raise exception 'invalid gift';
  end if;
  if expected is distinct from g.revision then raise exception 'garden changed'; end if;
  if kind is null or kind not in ('olive','palm','orange','rose','jasmine','lavender','blueRose','cherry','goldPalm') then raise exception 'invalid species'; end if;
  select user_id into friend from public.ghiras_seed_codes where code=friend_code;
  if friend is null or friend=u then raise exception 'invalid friend code'; end if;
  n:=coalesce((g.state->'seeds'->>kind)::bigint,0);
  if n<1 or n>10000000 then raise exception 'no seed available'; end if;
  insert into public.ghiras_seed_gifts(id,sender,recipient,species) values(request_id,u,friend,kind);
  n:=n-1;
 else
  if not found or gift.recipient<>u then raise exception 'invalid gift'; end if;
  if gift.claimed_at is not null then return jsonb_build_object('ok',true,'revision',g.revision); end if;
  if expected is distinct from g.revision then raise exception 'garden changed'; end if;
  kind:=gift.species;
  n:=coalesce((g.state->'seeds'->>kind)::bigint,0);
  if n<0 or n>=10000000 then raise exception 'invalid inventory'; end if;
  n:=n+1;
  update public.ghiras_seed_gifts set claimed_at=now() where id=request_id;
 end if;
 update public.ghiras_garden_care set state=jsonb_set(state,array['seeds',kind],to_jsonb(n),true),revision=revision+1,updated_at=now()
 where user_id=u returning revision into g.revision;
 return jsonb_build_object('ok',true,'revision',g.revision);
end $$;
revoke all on function ghiras_private.ghiras_seed_gift(text,uuid,uuid,text,bigint) from public,anon,authenticated;
grant execute on function ghiras_private.ghiras_seed_gift(text,uuid,uuid,text,bigint) to authenticated;
create function public.ghiras_seed_gift(action text,request_id uuid default null,friend_code uuid default null,kind text default null,expected bigint default null)
returns jsonb language sql security invoker set search_path='' as $$
 select ghiras_private.ghiras_seed_gift(action,request_id,friend_code,kind,expected)
$$;
revoke all on function public.ghiras_seed_gift(text,uuid,uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.ghiras_seed_gift(text,uuid,uuid,text,bigint) to authenticated;
commit;
