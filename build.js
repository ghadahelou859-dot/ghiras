import { build } from "esbuild";
const key = process.env.GHIRAS_PUBLISHABLE_KEY || "";
if (key && !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))
  throw Error("Only a Supabase publishable key is supported");
await build({
  entryPoints: ["src/vendor.js"],
  outfile: "dist/app.js",
  bundle: true,
  minify: true,
  define: { GHIRAS_KEY: JSON.stringify(key) },
});
// Distribute only the browser shell. The review SQL and tests stay outside it.
import { mkdir, copyFile, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { createHash } from "node:crypto";
const files = [
  "index.html",
  "manifest.webmanifest",
  "icons/192.png",
  "icons/512.png",
  "src/app.js",
  "src/cloud.js",
  "src/content.js",
  "src/style.css",
  "dist/app.js",
];
const digest = createHash("sha256");
for (const file of files) {
  await mkdir("www/" + dirname(file), { recursive: true });
  await copyFile(file, "www/" + file);
  digest.update(await readFile(file));
}
const worker = await readFile("sw.js", "utf8");
const version = digest.update(worker).digest("hex").slice(0, 16);
await writeFile(
  "www/sw.js",
  worker.replace(/prefix \+ ["']2["']/, 'prefix + "' + version + '"'),
);
