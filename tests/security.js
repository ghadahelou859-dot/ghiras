import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const db = new PGlite();
const [a, b, admin, p] = Array.from({ length: 4 }, () => randomUUID());
const exec = (sql) => db.exec(sql);
const value = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
await exec(`create schema auth; create table auth.users(id uuid primary key);
create role anon; create role authenticated; create role service_role bypassrls;
create function auth.uid() returns uuid language sql as $$select current_setting('request.uid',true)::uuid$$;
grant usage on schema auth to authenticated;
insert into auth.users values ('${a}'),('${b}'),('${admin}');`);
await exec(readFileSync("docs/ghiras-schema-reference.sql", "utf8"));
const migration = readFileSync(
  "supabase/migrations/202612160001_ghiras.sql",
  "utf8",
);
const audit = await exec(readFileSync("supabase/preflight.sql", "utf8"));
assert.equal(audit[1].rows.length, 9);
assert.equal(audit[2].rows.length, 12);
assert.equal(audit[4].rows.length, 41);
await exec("alter table ghiras_events disable row level security");
await assert.rejects(exec(migration), /disabled RLS/);
await exec(
  "rollback; alter table ghiras_events enable row level security; grant update(count_delta) on ghiras_events to authenticated",
);
await assert.rejects(exec(migration), /Baseline security mismatch/);
await exec(
  "rollback; revoke update(count_delta) on ghiras_events from authenticated",
);
const compareBaseline = readFileSync("supabase/check-baseline.sql", "utf8");
assert.ok(migration.includes(compareBaseline.trim().slice(0, -1)));
assert.deepEqual((await db.query(compareBaseline)).rows, []);
await exec("alter policy own_events_select on ghiras_events using (true)");
assert.equal(
  (await db.query(compareBaseline)).rows[0].object_name,
  "own_events_select",
);
await assert.rejects(exec(migration), /Baseline security mismatch/);
await exec(
  "rollback; alter policy own_events_select on ghiras_events using ((select auth.uid())=user_id)",
);

await exec(
  "alter table ghiras_events drop constraint ghiras_events_check, add constraint ghiras_events_check check (true)",
);
assert.equal(
  (await db.query(compareBaseline)).rows[0].object_name,
  "ghiras_events_check",
);
await assert.rejects(exec(migration), /Baseline security mismatch/);
await exec(
  "rollback; alter table ghiras_events drop constraint ghiras_events_check, add constraint ghiras_events_check check (not community_eligible or source='counter')",
);
await exec(
  "create function test_trigger() returns trigger language plpgsql as $$ begin return new; end $$; create trigger test_hook before insert on ghiras_events for each row execute function test_trigger()",
);
await assert.rejects(exec(migration), /Baseline security mismatch/);
await exec("rollback; drop trigger test_hook on ghiras_events");

// Rehearse both rollback and commit with a private history predating the migration.
const legacy = randomUUID(),
  legacyPlan = randomUUID();
await exec(`insert into auth.users values ('${legacy}');
 insert into ghiras_plans(id,user_id,arabic_text,start_count,current_target,step_days,step_count,final_target,mode,start_date)
 values ('${legacyPlan}','${legacy}','سابق',5,5,2,2,15,'adaptive',current_date-10);
 insert into ghiras_events(id,user_id,plan_id,local_day,source,count_delta)
 values (gen_random_uuid(),'${legacy}','${legacyPlan}',current_date-1,'manual',23);
 insert into ghiras_daily_targets values ('${legacy}','${legacyPlan}',current_date-1,5)`);
const history = () =>
  value(`select jsonb_build_array(
 (select to_jsonb(p)-array['step_anchor','revision','archived_on','visual_type'] from ghiras_plans p where id='${legacyPlan}'),
 (select to_jsonb(e)-array['reversal_of','campaign_id'] from ghiras_events e where plan_id='${legacyPlan}'),
 (select to_jsonb(t) from ghiras_daily_targets t where plan_id='${legacyPlan}'))`);
const original = await history();
assert.match(migration, /commit;\s*$/);
await exec(migration.replace(/commit;\s*$/, "rollback;"));
assert.deepEqual(await history(), original);
assert.equal(await value("select to_regclass('public.ghiras_feedback')"), null);
await exec(migration);
assert.deepEqual(await history(), original);

assert.equal(
  await value(
    "select count(*)::int from pg_class where relnamespace='public'::regnamespace and relname ~ '^ghiras_' and relkind='r' and relrowsecurity",
  ),
  11,
);
await exec(
  `insert into ghiras_admin_members values ('${admin}'); set role anon`,
);
await assert.rejects(exec("select ghiras_submit('[]')"), /permission denied/);
const login = (id) => exec(`set role authenticated; set request.uid='${id}'`);
await login(a);
await exec(`insert into ghiras_preferences(user_id) values ('${a}');
insert into ghiras_plans(id,user_id,arabic_text,start_count,current_target,step_days,step_count,final_target,mode,start_date)
values ('${p}','${a}','ذكر',1,1,1,1,10,'adaptive',current_date)`);
const event = (props = {}) => ({
  id: randomUUID(),
  day: "today",
  plan: p,
  source: "counter",
  delta: 1,
  share: true,
  analytics: true,
  ...props,
});
const send = (...rows) =>
  exec(`select ghiras_submit('${JSON.stringify(rows)}')`);
const total = () => value("select (ghiras_totals()->>'total')::int");
const count = (table) => value("select count(*)::int from ghiras_" + table);
await send(event());
assert.equal(await total(), 0);
await exec(
  "update ghiras_preferences set community_opt_in=true,analytics_opt_in=true",
);
const tap = event();
await send(tap, tap, event({ source: "manual", delta: 15 }));
await assert.rejects(
  send({ ...tap, source: "manual" }),
  /event identity conflict/,
);
await assert.rejects(send(), /invalid batch/);
await assert.rejects(send(event(), event({ delta: 2 })), /invalid counter/);
assert.equal(await total(), 1);
assert.equal(await count("events"), 3);
await assert.rejects(send(event({ delta: 50 })), /invalid counter/);
await assert.rejects(
  send(event({ source: "manual", delta: -16 })),
  /invalid correction/,
);
await assert.rejects(
  exec("insert into ghiras_events default values"),
  /permission denied/,
);
await assert.rejects(
  exec("insert into ghiras_daily_targets default values"),
  /permission denied/,
);
await assert.rejects(
  exec("select ghiras_report()"),
  /insufficient_privilege|permission denied/,
);
await assert.rejects(
  exec("insert into ghiras_library(arabic_text) values ('x')"),
  /row-level/,
);
await assert.rejects(
  exec(`insert into ghiras_admin_members values ('${a}')`),
  /permission denied/,
);
await exec("insert into ghiras_feedback(body) values ('ملاحظة')");
assert.equal(await count("feedback"), 0);
await login(b);
for (const table of ["preferences", "plans", "events", "daily_targets"])
  assert.equal(await count(table), 0);
await assert.rejects(send(event()), /invalid plan/);
await login(a);
await exec("update ghiras_preferences set community_opt_in=false");
await send(
  event({ delta: -1, undo: tap.id }),
  event({ delta: -1, undo: tap.id }),
);
assert.equal(await total(), 0);
await login(admin);
assert.equal(await count("feedback"), 1);
assert.equal(await count("events"), 0);
const report = await value("select ghiras_report()");
assert.equal(report.manual, 15);
assert.equal(report.counter, 0);
await exec(
  "insert into ghiras_themes(name,published,starts_at) values ('future',true,now()+interval '1 day'),('live',true,now())",
);
await login(b);
assert.equal(await count("themes"), 1);
await login(admin);
const c = randomUUID();
await exec(`insert into ghiras_campaigns(id,title,starts_at,ends_at,goal,published)
 values ('${c}','غراس',now()-interval '1 day',now()+interval '1 day',50,true)`);
await login(a);
await exec(
  "update ghiras_preferences set community_opt_in=true,analytics_opt_in=false",
);
await send(
  event({ campaign: c }),
  event({ source: "manual", delta: 2, campaign: c }),
);
assert.equal(await total(), 1);
assert.equal((await value("select ghiras_totals()")).campaigns[c], 1);
await send(event({ day: "tomorrow", target: 999 }));
assert.equal(
  await value(
    "select target from ghiras_daily_targets where local_day=current_date+1",
  ),
  2,
);
await login(admin);
assert.equal((await value("select ghiras_report()")).participants, 0);
await login(b);
await assert.rejects(
  exec(
    "insert into ghiras_costs(label,usd,incurred) values ('test',0,current_date)",
  ),
  /row-level/,
);
await assert.rejects(
  exec("insert into ghiras_themes(name) values ('test')"),
  /row-level/,
);
await assert.rejects(
  exec(
    "insert into ghiras_campaigns(title,starts_at,ends_at,goal) values ('test',now(),now()+interval '1 day',5)",
  ),
  /row-level/,
);
await login(admin);
await exec(`update ghiras_campaigns set published=false where id='${c}'`);
await exec("set role anon");
assert.deepEqual((await value("select ghiras_totals()")).campaigns, {});
assert.equal(await total(), 2);
await assert.rejects(exec("select ghiras_report()"), /permission denied/);
await assert.rejects(exec("select ghiras_is_admin()"), /permission denied/);
await exec(
  `reset role; delete from ghiras_admin_members where user_id='${admin}'`,
);
await login(admin);
assert.equal(await value("select ghiras_is_admin()"), false);
assert.equal(await count("feedback"), 0);
await assert.rejects(
  exec("select ghiras_report()"),
  /insufficient_privilege|permission denied/,
);
await exec("reset role");
const extraSql = readFileSync(
  "supabase/migrations/202612160002_extra.sql",
  "utf8",
);
await exec(extraSql.replace(/commit;\s*$/, "rollback;"));
assert.equal(
  await value("select to_regclass('public.ghiras_extra_days')"),
  null,
);
await exec(extraSql);
const postcheck = readFileSync("supabase/check-after.sql", "utf8");
assert.deepEqual((await db.query(postcheck)).rows, []);
await exec(
  "begin; grant update(qty) on ghiras_extra_counts to authenticated; alter policy own_days on ghiras_extra_days using(true)",
);
assert.equal((await db.query(postcheck)).rows.length, 2);
await exec("rollback");
await exec(`insert into ghiras_admin_members(user_id) values ('${admin}')`);
const phone = randomUUID(),
  tablet = randomUUID();
const extra = (device = phone, updates = [], offset = 0) =>
  value(
    `select ghiras_extra_sync('${device}',current_date+(${offset}),'${JSON.stringify(updates)}')`,
  );
await exec("set role anon");
await assert.rejects(extra(), /permission denied/);
await login(legacy);
assert.deepEqual(await extra(), []);
await assert.rejects(
  exec("insert into ghiras_extra_library(arabic_text,goal) values('ذكر',1)"),
  /row-level/,
);
await assert.rejects(
  exec("insert into ghiras_extra_days default values"),
  /permission denied/,
);
await assert.rejects(
  exec("insert into ghiras_extra_counts default values"),
  /permission denied/,
);
const [assigned] = await extra(phone, [], -1);
const change = (qty, revision) => ({ ...assigned, qty, revision });
const mine = async (qty, rev) => (await extra(phone, [change(qty, rev)]))[0];
assert.equal((await mine(3, 3)).qty, 3);
assert.equal((await mine(3, 3)).qty, 3);
assert.equal((await mine(2, 4)).qty, 2);
assert.equal((await mine(3, 3)).qty, 2);
assert.equal((await extra(tablet, [change(5, 5)]))[0].others, 2);
assert.equal((await extra())[0].others, 5);
await assert.rejects(
  extra(phone, [{ ...assigned, item: randomUUID() }]),
  /unknown assignment/,
);
await login(b);
assert.equal(await count("extra_days"), 0);
assert.equal(await count("extra_counts"), 0);
await assert.rejects(extra(phone, [assigned]), /unknown assignment/);
await login(admin);
assert.equal(await count("extra_days"), 0);
assert.equal(await count("extra_counts"), 0);
await exec(
  `update ghiras_extra_library set arabic_text='جديد',goal=7 where id='${assigned.item}'`,
);
await login(legacy);
assert.equal((await extra())[0].text, assigned.text);
assert.equal((await extra())[0].goal, assigned.goal);
for (const offset of [0, 1]) {
  await exec(
    `select ghiras_submit(jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'plan','${legacyPlan}','source','manual','day',current_date+${offset},'delta',15)))`,
  );
  if (offset === 1) {
    await login(admin);
    await exec(
      "update ghiras_extra_library set published=false where id not in (select id from ghiras_extra_library order by id limit 2)",
    );
    await login(legacy);
  }
  const days = await extra(phone, [], offset);
  assert.equal(new Set(days.map((x) => x.item)).size, 2);
  assert.equal(Math.max(...days.map((x) => x.cycle)), 1 + offset);
  assert.equal((await extra(tablet, [], offset)).length, offset + 2);
}
await login(admin);
await exec(
  "insert into ghiras_extra_library(arabic_text,goal) values('مسودة',8)",
);
await exec("set role anon");
assert.equal(await count("extra_library"), 2);
console.log(
  "Extra assignments, two devices, retries, snapshots and RLS passed",
);
await exec("reset role");
await exec(
  readFileSync(
    "supabase/migrations/202612180001_admin_private_report.sql",
    "utf8",
  ),
);
await login(a);
await exec("update ghiras_preferences set analytics_opt_in=true");
await send(event({ analytics: true }));
await assert.rejects(
  exec("select ghiras_report()"),
  /permission denied|insufficient_privilege/,
);
await login(admin);
const privateReport = await value("select ghiras_report()");
assert.equal(privateReport.individuals.length, 1);
const member = privateReport.individuals[0];
assert.match(member.code, /^[a-f0-9]{16}$/);
assert.equal(member.active_days, 1);
assert.equal(member.streak, 1);
assert.ok(member.counter >= 1);
assert.ok(!JSON.stringify(privateReport.individuals).includes(a));
assert.equal(await count("events"), 0);
await login(a);
await exec("update ghiras_preferences set analytics_opt_in=false");
await login(admin);
assert.equal((await value("select ghiras_report()")).individuals.length, 0);
console.log("Consent-based private admin summaries and revocation passed");
await exec("reset role");
await exec(readFileSync("supabase/migrations/202612180002_api_hardening.sql","utf8"));
assert.deepEqual((await db.query(readFileSync("supabase/check-after-hardening.sql","utf8"))).rows, []);
await exec("set role anon");
assert.equal(typeof (await value("select ghiras_totals()")).total,"number");
await assert.rejects(exec("select ghiras_submit('[]')"),/permission denied/);
await login(a);
await exec("update ghiras_preferences set community_opt_in=true,analytics_opt_in=true");
await send(event({analytics:true}));
await assert.rejects(exec("select ghiras_report()"),/permission denied|insufficient_privilege/);
await login(b);
assert.equal(await count("events"),0);
await assert.rejects(send(event()),/invalid plan/);
await login(admin);
assert.equal((await value("select ghiras_report()")).individuals.length,1);
assert.ok(await count("themes")>=1);
await exec("reset role");
console.log("Private elevated helper, invoker RPC, published and admin policy checks passed");
await exec(readFileSync("supabase/migrations/202612180004_reward_policy.sql","utf8"));
await exec(readFileSync("supabase/migrations/202612180005_extra_manual.sql","utf8"));
await exec("set role anon");
assert.equal(await count("reward_policy"),1);
await assert.rejects(exec("update ghiras_reward_policy set revision=2"),/permission denied/);
await login(a);
assert.equal((await db.query("update ghiras_reward_policy set revision=2 returning revision")).rows.length,0);
await login(legacy);
const totalsBefore=await value("select ghiras_totals()");
const x=(await extra(phone)).find(x=>x.day===assigned.day);
const manualChange={day:x.day,item:x.item,qty:x.qty,revision:x.revision+1,manual:1000};
let result=(await extra(phone,[manualChange])).find(y=>y.day===x.day);
assert.equal(result.manual,1000);
assert.equal((await extra(phone,[manualChange])).find(y=>y.day===x.day).manual,1000);
assert.equal((await extra(tablet)).find(y=>y.day===x.day).manualOthers,1000);
result=(await extra(phone,[{...manualChange,revision:manualChange.revision+1,manual:500}])).find(y=>y.day===x.day);
assert.equal(result.manual,500);
assert.equal((await extra(phone,[manualChange])).find(y=>y.day===x.day).manual,500);
assert.deepEqual(await value("select ghiras_totals()"),totalsBefore);
await login(b);
assert.equal(await count("extra_counts"),0);
await login(admin);
assert.equal((await db.query("update ghiras_reward_policy set revision=2 returning revision")).rows.length,1);
await assert.rejects(exec("update ghiras_reward_policy set configuration='{}'"),/check constraint/);
await exec("reset role");
console.log("Manual extras: separate source, two devices, correction, replay, public totals unchanged; admin settings RLS passed");
await exec(readFileSync("supabase/migrations/202612180003_garden_care.sql","utf8"));
await exec(readFileSync("supabase/migrations/202612180006_seed_gifts.sql","utf8"));
await login(a);
await exec(`insert into ghiras_garden_care(user_id,state) values ('${a}','{"version":1,"seeds":{"olive":2}}')`);
const giftId=randomUUID();
await login(b);
await exec(`insert into ghiras_garden_care(user_id,state) values ('${b}','{"version":1,"seeds":{"olive":0}}')`);
const code=(await value("select ghiras_seed_gift('list')")).code;
await login(a);
const sendGift=`select ghiras_seed_gift('send','${giftId}','${code}','olive',1)`;
assert((await value(sendGift)).ok);
assert((await value(sendGift)).ok);
assert.equal(await value("select (state->'seeds'->>'olive')::int from ghiras_garden_care"),1);
await login(b);
const claimGift=`select ghiras_seed_gift('claim','${giftId}',null,null,1)`;
assert((await value(claimGift)).ok);
assert((await value(claimGift)).ok);
assert.equal(await value("select (state->'seeds'->>'olive')::int from ghiras_garden_care"),1);
await login(admin);
await assert.rejects(exec("select * from ghiras_seed_gifts"),/permission denied/);
await exec("reset role;set role anon");
await assert.rejects(exec("select ghiras_seed_gift('list')"),/permission denied/);
await exec("reset role");
console.log("Seed transfer, account-specific codes, atomic debit/credit and replay protection passed");
await db.close();
console.log(
  "RLS, consent, retries, reversal, administration and theme schedule passed",
);
