/*
 * Service worker of the door application (P09, D-103). Scope: /accueil only.
 *  1. when the door page cannot be loaded (no network), it serves the copy kept while online. That page is an empty shell:
 *     the list of people is in IndexedDB, sealed with the PIN, never in a cache;
 *  2. it serves the script files (`/_next/static/*`) from the cache the page filled while online.
 * It never stores an API answer (the list and the passes travel through `/api`, which is never cached, D-077).
 */
const CACHE = "accueil-hors-ligne-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(request, { cacheName: CACHE }).then((hit) => hit || fetch(request)));
    return;
  }
  if (request.mode === "navigate" && /^\/accueil\/[0-9a-f-]{36}\/?$/i.test(url.pathname)) {
    event.respondWith(
      fetch(request).catch(
        async () =>
          (await caches.match(url.pathname.replace(/\/$/, ""), { cacheName: CACHE, ignoreVary: true })) ||
          Response.error(),
      ),
    );
  }
});
