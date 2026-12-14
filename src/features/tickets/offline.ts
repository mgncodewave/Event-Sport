import { SHELL_CACHE } from "./store";

export const OFFLINE_PATH = "/billet-hors-ligne";
/** The offline page of receipts (E2): same worker, same cache, same rule (no personal datum in the page). */
export const RECEIPT_OFFLINE_PATH = "/recu-hors-ligne";
const SHELLS = [OFFLINE_PATH, RECEIPT_OFFLINE_PATH];

/**
 * While online, makes the ticket available without network: registers the small service worker and keeps the offline
 * page (and the script files it needs) in the cache. The page holds no personal datum: the ticket is drawn from IndexedDB.
 * Best effort and silent: a browser without service workers simply shows the ticket online only.
 */
export async function prepareOffline(): Promise<void> {
  if (!("serviceWorker" in navigator) || !("caches" in window)) return;
  try {
    await navigator.serviceWorker.register("/sw-billet.js", { scope: "/" });
    const pages = await Promise.all(
      SHELLS.map((path) => fetch(path, { credentials: "omit", cache: "no-store" }).catch(() => null)),
    );
    if (pages.some((response) => !response?.ok)) return;
    const pattern = /\/_next\/static\/[^"'\s)\\]+/g;
    const found = new Set<string>();
    for (const response of pages) {
      for (const path of (await (response as Response).clone().text()).match(pattern) ?? []) found.add(path);
    }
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
    await Promise.all(SHELLS.map((path, i) => cache.put(path, pages[i] as Response)));
    const known = new Set((await cache.keys()).map((request) => new URL(request.url).pathname));
    await Promise.all(assets.filter((path) => !known.has(path)).map((path) => cache.add(path).catch(() => undefined)));
    // Drop files of an older build the new page no longer uses.
    const wanted = new Set([...SHELLS, ...assets]);
    for (const request of await cache.keys()) {
      if (!wanted.has(new URL(request.url).pathname)) await cache.delete(request);
    }
  } catch {
    // Offline display is a comfort, never a condition.
  }
}
