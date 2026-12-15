// Bump the version whenever a shell file changes.
const prefix = "ghiras-shell-" + self.registration.scope + "-";
const version = prefix + "2";
const assets = [
  "src/app.js",
  "src/cloud.js",
  "src/style.css",
  "src/content.js",
  "dist/app.js",
  "index.html",
  "manifest.webmanifest",
  "icons/192.png",
  "icons/512.png",
];
const urls = assets.map((path) => new URL(path, self.registration.scope).href);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(version)
      .then((cache) =>
        cache.addAll(urls.map((url) => new Request(url, { cache: "reload" }))),
      ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== version) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

// Only the public app shell. Never cache API calls or authentication responses.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.headers.has("authorization")) return;
  const url = new URL(req.url);
  if (req.mode === "navigate") url.search = "";
  const key =
    url.href === self.registration.scope
      ? new URL("index.html", self.registration.scope).href
      : url.href;
  if (!urls.includes(key)) return;
  event.respondWith(
    caches
      .open(version)
      .then(async (cache) => (await cache.match(key)) || fetch(req)),
  );
});
