// Shows a clear page when a phone has no connection. It keeps nothing else on purpose: prices, stock and orders must
// never be old ones (docs/specs/mobile-app.md). Raise VERSION after changing the offline page or the logo.
const VERSION = "maehai-shop-1";
const PAGES = ["/th/offline.html", "/en/offline.html"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll([...PAGES, "/brand/logo.png"].map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    // Only this app's own: the back office keeps its page at the same address, under another name.
    for (const key of await caches.keys()) if (key.startsWith("maehai-shop-") && key !== VERSION) await caches.delete(key);
    await self.registration.navigationPreload?.enable();
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const { pathname, origin } = new URL(e.request.url);
  if (origin !== self.location.origin) return;
  if (pathname === "/brand/logo.png") {
    e.respondWith(fetch(e.request).catch(async () => (await caches.match(pathname)) ?? Response.error()));
    return;
  }
  if (e.request.mode !== "navigate" || /^\/(admin|api|django-admin|media|static)(\/|$)/.test(pathname)) return;
  e.respondWith((async () => {
    try {
      return (await e.preloadResponse) || (await fetch(e.request));
    } catch {
      return (await caches.match(/^\/en(\/|$)/.test(pathname) ? PAGES[1] : PAGES[0])) ?? Response.error();
    }
  })());
});
