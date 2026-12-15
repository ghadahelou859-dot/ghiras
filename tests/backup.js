import { isolated, exporter, verify } from "../scripts/backup.js";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const db = await isolated();
const dump = async () => (await db.query(exporter)).rows[0].ghiras_backup;
await db.exec(readFileSync("docs/ghiras-schema-reference.sql", "utf8"));
const empty = await dump();
assert.ok(Object.values((await verify(empty)).counts).every((n) => n === 0));
await db.exec(`
 insert into ghiras_library(arabic_text,published) values ('ذكر خاص بالاختبار', false),('ذكر منشور',true);
 insert into ghiras_themes(name,configuration) values ('ربيع','{"a":"ورد","n":9007199254740993}');
 insert into ghiras_community_snapshot(total_count) values (9007199254740993);
 insert into ghiras_campaigns(title,starts_at,ends_at,goal) values ('نص '' تجريبي',now(),now()+interval '1 day',100);`);
const token = await dump();
const csv = '"ghiras_backup"\r\n"' + token + '"\r\n';
const result = await verify(csv);
assert.equal(result.counts.ghiras_library, 2);
assert.equal(result.counts.ghiras_campaigns, 1);
assert.equal(result.counts.ghiras_themes, 1);
assert.equal(result.counts.ghiras_community_snapshot, 1);
const checkHash = async () =>
  (await db.query(readFileSync("supabase/check-snapshot.sql", "utf8"))).rows[0]
    .data_sha256;
assert.equal(await checkHash(), result.dataHash);
await db.exec("update ghiras_themes set name='تغيير بلا إضافة'");
assert.notEqual(await checkHash(), result.dataHash);
await assert.rejects(verify(token.slice(0, -10)), /SHA-256/);
await db.exec("alter policy published_library on ghiras_library using(true)");
await assert.rejects(verify(await dump()), /Catalog mismatch: policies/);
await db.exec("insert into auth.users values(gen_random_uuid())");
assert.equal(await dump(), "STOP_PRIVATE_DATA_REQUIRES_FULL_BACKUP");
assert.equal(await checkHash(), "STOP_PRIVATE_DATA");
await db.close();
console.log(
  "Empty and populated restore, private draft, bigint, corruption, policy drift and account guard passed",
);
