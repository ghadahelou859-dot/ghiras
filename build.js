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
  "src/garden-ui.js",
  "src/cloud.js",
  "src/content.js",
  "src/style.css",
  "dist/app.js",
];
const privatePreview = process.env.GHIRAS_PRIVATE_PREVIEW === "1";
const digest = createHash("sha256");
for (const file of files) {
  await mkdir("www/" + dirname(file), { recursive: true });
  await copyFile(file, "www/" + file);
  if (privatePreview && file === "index.html") {
    const html = await readFile(file, "utf8");
    await writeFile("www/" + file, html.replace('name="ghiras-private-preview" content="false"', 'name="ghiras-private-preview" content="true"'));
  }
  digest.update(await readFile("www/" + file));
}
const worker = (await readFile("sw.js", "utf8")).replace(
  "const privateBuild = false;",
  "const privateBuild = " + privatePreview + ";",
);
const version = digest.update(worker).digest("hex").slice(0, 16);
await writeFile(
  "www/sw.js",
  worker.replace(/prefix \+ ["']2["']/, 'prefix + "' + version + '"'),
);
