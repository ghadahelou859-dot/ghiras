// Bump the version whenever a shell file changes.
const prefix = "ghiras-shell-" + self.registration.scope + "-";
const version = prefix + "2";
const privateBuild = false;
const privatePreview =
  privateBuild || new URL(self.registration.scope).hostname.endsWith(".chatgpt.site");
const assets = [
  "assets/identity/terrace-day.webp",
  ...["olive","palm","orange","lemon","pomegranate","fig","grape","almond","apple","rose","jasmine","lavender","seasonal","blueRose","cherry","goldPalm"].map(kind=>"assets/plants/"+kind+".webp"),
  "src/app.js",
  "src/garden-ui.js",
  "src/orchard-ui.js",
  "assets/orchard/olive-cover.jpg",
  ...Array.from({length:5},(_,i)=>"assets/orchard/olive-stage-"+i+".jpg"),
  "src/cloud.js",
  "src/style.css",
  "src/content.js",
  "dist/app.js",
  "", // Use the canonical root, not index.html (some hosts redirect it).
  "manifest.webmanifest",
  "icons/192.png",
  "icons/512.png",
];
const urls = assets.map((path) => new URL(path, self.registration.scope).href);

self.addEventListener("install", (event) => {
  if (privatePreview) {
    event.waitUntil(self.skipWaiting());
    return;
  }
  // Never populate the offline shell with redirected sign-in responses.
  event.waitUntil(
    caches
      .open(version)
      .then((cache) => cache.addAll(urls.map((url) => new Request(url, {
        cache: "reload",
        redirect: "error",
      })))),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && (privatePreview || key !== version))
          await caches.delete(key);
      }
      await self.clients.claim();
      // Retire previously installed workers on protected Sites. This only
      // clears Ghiras shell caches, not account data or pending counts.
      if (privatePreview) await self.registration.unregister();
    })(),
  );
});

// Private hosting is network-only, including all authentication redirects.
// Let the browser handle them natively (especially iOS Safari).
if (!privatePreview) {
  self.addEventListener("fetch", (event) => {
    const req = event.request;
    if (req.method !== "GET" || req.headers.has("authorization")) return;
    const url = new URL(req.url);
    // Never intercept authentication callbacks or other query navigations.
    if (url.search || url.hash) return;
    const root = self.registration.scope;
    const key = url.href === new URL("index.html", root).href ? root : url.href;
    if (!urls.includes(key)) return;
    event.respondWith(
      caches.open(version).then(async (cache) => {
        const cached = await cache.match(key);
        // Reject any redirected cache response left by an older build.
        if (cached && !cached.redirected && cached.type !== "opaqueredirect")
          return cached;
        return fetch(req);
      }),
    );
  });
}
