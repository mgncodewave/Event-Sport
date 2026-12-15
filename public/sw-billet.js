/*
 * Service worker of the ticket screen (P08, D-099). It does two things only:
 *  1. when the ticket page of a file cannot be loaded (no network), it sends the phone to the offline page, which draws
 *     the ticket from what this phone stored (IndexedDB);
 *  2. it serves the files of that offline page (`/_next/static/*`) from the cache the ticket page filled while online.
 * It never stores a page of a person, an API answer or a document (D-077). The cache is emptied at sign-out.
 */
const CACHE = "billet-hors-ligne-v1";
const SHELL = "/billet-hors-ligne";
const TICKET_PAGE = /^\/inscriptions\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/billet\/?$/i;
// E2: a receipt already opened on this phone is drawn from what the phone kept (localStorage), same rule as the ticket.
const RECEIPT_SHELL = "/recu-hors-ligne";
const RECEIPT_PAGE = /^\/recus\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/")) {
    // `match` with a cache name only reads: `caches.open` would re-create a cache erased at sign-out.
    event.respondWith(caches.match(request, { cacheName: CACHE }).then((hit) => hit || fetch(request)));
    return;
  }
  if (request.mode !== "navigate") return;

  const ticket = TICKET_PAGE.exec(url.pathname);
  if (ticket) {
    event.respondWith(
      fetch(request).catch(() =>
        Response.redirect(new URL(`${SHELL}?id=${ticket[1]}`, self.location.origin).href, 302),
      ),
    );
    return;
  }
  const receipt = RECEIPT_PAGE.exec(url.pathname);
  if (receipt) {
    event.respondWith(
      fetch(request).catch(() =>
        Response.redirect(new URL(`${RECEIPT_SHELL}?id=${receipt[1]}`, self.location.origin).href, 302),
      ),
    );
    return;
  }
  if (url.pathname === SHELL || url.pathname === RECEIPT_SHELL) {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match(url.pathname, { cacheName: CACHE })) || Response.error()),
    );
  }
});
