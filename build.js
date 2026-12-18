import { build } from "esbuild";
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
// The large original GLBs and PBR textures are reproducible from this script.
if (!existsSync("assets/orchard/olive-4-high.glb") || !existsSync("assets/orchard/bark-normal.jpg"))
  execFileSync("python3", ["scripts/generate_olive.py"], {stdio:"inherit"});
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
await build({entryPoints:["src/orchard-scene.js"],outfile:"dist/orchard-scene.js",format:"esm",bundle:true,minify:true});
// Distribute only the browser shell. The review SQL and tests stay outside it.
import { mkdir, copyFile, readFile, writeFile, readdir } from "node:fs/promises";
import { dirname } from "node:path";
import { createHash } from "node:crypto";
const files = [
  "index.html",
  "manifest.webmanifest",
  "icons/192.png",
  "icons/512.png",
  "src/app.js",
  "src/garden-ui.js",
  "src/orchard-ui.js",
  "dist/orchard-scene.js",
  "src/cloud.js",
  "src/content.js",
  "src/style.css",
  "dist/app.js",
];
for (const name of await readdir("assets/orchard")) if (/\.(glb|jpg)$/.test(name)) files.push("assets/orchard/"+name);
for (const dir of ["assets/identity","assets/plants"]) for (const name of await readdir(dir)) if (/\.webp$/.test(name)) files.push(dir+"/"+name);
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
