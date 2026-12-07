import { SHELL_CACHE } from "./store";

export const OFFLINE_PATH = "/billet-hors-ligne";

/**
 * While online, makes the ticket available without network: registers the small service worker and keeps the offline
 * page (and the script files it needs) in the cache. The page holds no personal datum: the ticket is drawn from IndexedDB.
 * Best effort and silent: a browser without service workers simply shows the ticket online only.
 */
export async function prepareOffline(): Promise<void> {
  if (!("serviceWorker" in navigator) || !("caches" in window)) return;
  try {
    await navigator.serviceWorker.register("/sw-billet.js", { scope: "/" });
    const response = await fetch(OFFLINE_PATH, { credentials: "omit", cache: "no-store" });
    if (!response.ok) return;
    const html = await response.clone().text();
    const pattern = /\/_next\/static\/[^"'\s)\\]+/g;
    const found = new Set(html.match(pattern) ?? []);
    // Fonts and images are named inside the style sheets, not in the page.
    for (const sheet of [...found].filter((path) => path.endsWith(".css"))) {
      const css = await fetch(sheet, { credentials: "omit" }).then(
        (r) => (r.ok ? r.text() : ""),
        () => "",
      );
      for (const path of css.match(pattern) ?? []) found.add(path);
    }
    const assets = [...found];
    const cache = await caches.open(SHELL_CACHE);
    await cache.put(OFFLINE_PATH, response);
    const known = new Set((await cache.keys()).map((request) => new URL(request.url).pathname));
    await Promise.all(assets.filter((path) => !known.has(path)).map((path) => cache.add(path).catch(() => undefined)));
    // Drop files of an older build the new page no longer uses.
    const wanted = new Set([OFFLINE_PATH, ...assets]);
    for (const request of await cache.keys()) {
      if (!wanted.has(new URL(request.url).pathname)) await cache.delete(request);
    }
  } catch {
    // Offline display is a comfort, never a condition.
  }
}
