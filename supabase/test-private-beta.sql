-- Integration rehearsal on the dedicated private beta database.
-- No email is sent and no test account, consent or event survives ROLLBACK.
-- Run only against the existing Ghiras project, not a shared production DB.
begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); manager uuid:=gen_random_uuid();
 p uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); dev1 uuid:=gen_random_uuid(); dev2 uuid:=gen_random_uuid();
 batch jsonb; assignment jsonb; x jsonb; baseline bigint; failed boolean;
begin
 if exists(select from auth.users) then raise exception 'Run on empty private beta only'; end if;
 insert into auth.users(id) values(a),(b),(manager);
 insert into public.ghiras_admin_members(user_id) values(manager);
 baseline:=(public.ghiras_totals()->>'total')::bigint;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 set local role authenticated;
 insert into public.ghiras_preferences(user_id,community_opt_in,analytics_opt_in) values(a,true,true);
 insert into public.ghiras_plans(id,user_id,arabic_text,start_count,current_target,step_days,step_count,final_target,mode,start_date)
 values(p,a,'اختبار مؤقت',2,2,1,1,10,'calendar',current_date);
 batch:=jsonb_build_array(jsonb_build_object('id',e,'plan',p,'day',current_date,'source','counter','delta',1,'share',true,'analytics',true),
 jsonb_build_object('id',gen_random_uuid(),'plan',p,'day',current_date,'source','manual','delta',2,'share',true,'analytics',true));
 perform public.ghiras_submit(batch);
 perform public.ghiras_submit(batch);
 if (select count(*) from public.ghiras_events)<>2 or (public.ghiras_totals()->>'total')::bigint<>baseline+1 then raise exception 'Idempotence or community exclusion failed'; end if;
 assignment:=public.ghiras_extra_sync(dev1,current_date,'[]')->0;
 if assignment is null then raise exception 'Extra assignment missing'; end if;
 x:=public.ghiras_extra_sync(dev1,current_date,jsonb_build_array(jsonb_build_object('day',current_date,'item',assignment->>'item','qty',2,'revision',2)))->0;
 if (x->>'qty')::int<>2 then raise exception 'Extra device count failed'; end if;
 x:=public.ghiras_extra_sync(dev2,current_date,jsonb_build_array(jsonb_build_object('day',current_date,'item',assignment->>'item','qty',3,'revision',3)))->0;
 if (x->>'others')::int<>2 or (x->>'qty')::int<>3 then raise exception 'Cross-device extra count failed'; end if;
 failed:=false;
 begin perform public.ghiras_report(); exception when insufficient_privilege then failed:=true; end;
 if not failed then raise exception 'Non-admin report access'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
 if exists(select from public.ghiras_events) or exists(select from public.ghiras_extra_days) or exists(select from public.ghiras_plans) then raise exception 'Account isolation failed'; end if;
 failed:=false;
 begin perform public.ghiras_submit(batch); exception when others then failed:=true; end;
 if not failed then raise exception 'Cross-account submission allowed'; end if;
 perform set_config('request.jwt.claim.sub',manager::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',manager,'role','authenticated')::text,true);
 x:=public.ghiras_report();
 if jsonb_array_length(x->'individuals')<>1 or (x->'individuals'->0->>'counter')::int<>1 or (x->'individuals'->0->>'manual')::int<>2 or (x->'individuals'->0->>'streak')::int<>1 then raise exception 'Admin summary incorrect'; end if;
 if exists(select from public.ghiras_events) then raise exception 'Admin can inspect private ledger'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 update public.ghiras_preferences set analytics_opt_in=false where user_id=a;
 perform set_config('request.jwt.claim.sub',manager::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',manager,'role','authenticated')::text,true);
 if jsonb_array_length(public.ghiras_report()->'individuals')<>0 then raise exception 'Consent withdrawal failed'; end if;
 reset role;
end $$;
rollback;
select 'passed: role isolation, idempotence, manual exclusion, extras across devices, admin and consent' as result,
 (select count(*) from auth.users) as remaining_test_users,
 (select count(*) from public.ghiras_events) as remaining_test_events;
