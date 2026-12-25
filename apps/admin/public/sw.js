// Shows a clear page when there is no connection, and keeps nothing else: staff must never work from old orders or stock
// (docs/specs/mobile-app.md). Raise VERSION after changing offline.html.
const VERSION = "maehai-admin-1";
const PAGE = new URL("offline.html", self.registration.scope).href;      // under /admin/ on the server, / while developing

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.add(new Request(PAGE, { cache: "reload" }))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith("maehai-admin-") && key !== VERSION) await caches.delete(key);
    await self.registration.navigationPreload?.enable();
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith((async () => {
    try {
      return (await e.preloadResponse) || (await fetch(e.request));
    } catch {
      return (await caches.match(PAGE)) ?? Response.error();
    }
  })());
});
