import { PGlite } from "@electric-sql/pglite";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const file = (name) =>
  readFileSync(new URL("../" + name, import.meta.url), "utf8");
export const exporter = file("supabase/export-before-migration.sql");
const schema = file("docs/ghiras-schema-reference.sql");
const hash = (data) => createHash("sha256").update(data).digest("hex");
const tables = [...schema.matchAll(/CREATE TABLE public\.(ghiras_\w+) /g)].map(
  (m) => m[1],
);
const shared = [
  "ghiras_library",
  "ghiras_campaigns",
  "ghiras_themes",
  "ghiras_community_snapshot",
];
export async function isolated() {
  const db = new PGlite();
  await db.exec(`create schema auth; create table auth.users(id uuid primary key);
 create role anon; create role authenticated; create role service_role bypassrls;
 create function auth.uid() returns uuid language sql as $$select null::uuid$$;
 grant usage on schema auth to authenticated;`);
  return db;
}

function decode(csv) {
  const token = csv
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/^"?ghiras_backup"?\r?\n/, "")
    .replace(/^"|"$/g, "");
  const parts = /^GHIRAS1\.([0-9a-f]{64})\.([A-Za-z0-9+/]+=*)$/.exec(token);
  if (!parts) throw Error("Invalid export or STOP result");
  const payload = Buffer.from(parts[2], "base64");
  if (hash(payload) !== parts[1]) throw Error("SHA-256 mismatch");
  const obj = JSON.parse(payload.toString("utf8"));
  assert.equal(obj.format, "ghiras-before-v1");
  assert.ok(Number.isFinite(Date.parse(obj.captured)));
  return obj;
}

function catalog(value) {
  // PostgreSQL 18 flattens this specific nested AND.
  for (const row of value.constraints)
    if (row[1] === "ghiras_events_count_delta_check")
      row[2] = row[2].replace(
        "(((count_delta >= '-100000'::integer) AND (count_delta <= 100000)) AND",
        "((count_delta >= '-100000'::integer) AND (count_delta <= 100000) AND",
      );
  for (const arr of Object.values(value))
    if (arr)
      arr.sort((x, y) =>
        JSON.stringify(x).localeCompare(JSON.stringify(y), "en", {
          sensitivity: "variant",
        }),
      );
  return value;
}

export async function verify(csv) {
  const snapshot = decode(csv);
  // Preserve the original JSON text including 64-bit numbers. Only locally
  // reviewed schema and constant table names become executable statements.
  const data = Buffer.from(snapshot.rows, "utf8").toString("base64");
  const script = `-- Recovery only: empty, isolated Supabase database with auth.users and standard roles.
-- Snapshot ${new Date(snapshot.captured).toISOString()}. Never apply over live tables.
begin;
set local search_path=public,pg_catalog;
${schema}
set local row_security=off;
create temporary table ghiras_recovery_payload (payload jsonb) on commit drop;
insert into pg_temp.ghiras_recovery_payload values(convert_from(decode('${data}','base64'),'UTF8')::jsonb);
${shared
  .map(
    (
      name,
    ) => `insert into public.${name} select * from jsonb_populate_recordset(null::public.${name},
 (select payload->'${name}' from pg_temp.ghiras_recovery_payload));`,
  )
  .join("\n")}
commit;
`;
  const db = await isolated();
  try {
    await db.exec(script);
    const roundTrip = decode((await db.query(exporter)).rows[0].ghiras_backup);
    const actual = catalog(snapshot.catalog);
    for (const [name, expected] of Object.entries(catalog(roundTrip.catalog))) {
      assert.deepEqual(actual[name], expected, "Catalog mismatch: " + name);
    }
    const counts = {};
    const keys = await db.query("select jsonb_object_keys($1::jsonb) as k", [
      snapshot.rows,
    ]);
    assert.deepEqual(keys.rows.map((r) => r.k).sort(), [...tables].sort());
    for (const name of tables) {
      const {
        rows: [result],
      } = await db.query(
        `select count(*)::int as n,
     (select jsonb_agg(item order by item) from jsonb_array_elements($1::jsonb->$2::text) item)
     is not distinct from (select jsonb_agg(to_jsonb(t) order by to_jsonb(t)) from public.${name} t) as same
     from public.${name}`,
        [snapshot.rows, name],
      );
      assert.ok(result.same, "Restored data mismatch");
      counts[name] = result.n;
    }
    assert.equal(
      (await db.query(file("supabase/check-baseline.sql"))).rows.length,
      0,
    );
    const {
      rows: [fingerprint],
    } = await db.query(file("supabase/check-snapshot.sql"));
    assert.match(fingerprint.data_sha256, /^[a-f0-9]{64}$/);
    await db.exec("set role anon");
    await assert.rejects(
      db.query("select id from public.ghiras_events"),
      /permission denied/,
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from public.ghiras_library where not published",
        )
      ).rows[0].n,
      0,
    );
    return {
      script,
      counts,
      captured: snapshot.captured,
      dataHash: fingerprint.data_sha256,
    };
  } finally {
    await db.close();
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    const input = resolve(process.argv[2]);
    const csv = readFileSync(input, "utf8");
    const { script, counts, captured, dataHash } = await verify(csv);
    const dir = mkdtempSync(join(resolve(input, ".."), "ghiras-recovery-"));
    const files = {
      "snapshot.ghiras-backup": csv,
      "restore.sql": script,
      "counts.json": JSON.stringify({ captured, counts }, null, 2),
    };
    files.SHA256SUMS = Object.entries(files)
      .map(([k, v]) => hash(v) + "  " + k + "\n")
      .join("");
    for (const [name, body] of Object.entries(files))
      writeFileSync(join(dir, name), body, { mode: 0o600, flag: "wx" });
    console.log("data_sha256", dataHash);
    console.log("Isolated restore and comparison passed:", dir, counts);
  } catch (err) {
    console.error(
      "Verification failed. Do not migrate.",
      /^(Catalog mismatch: \w+|Invalid export or STOP result|SHA-256 mismatch)$/.test(
        err.message,
      )
        ? err.message
        : "Check the CSV, baseline and permissions.",
    );
    process.exitCode = 1;
  }
}
