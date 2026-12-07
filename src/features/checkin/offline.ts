export const DOOR_CACHE = "accueil-hors-ligne-v1";

/**
 * Makes the door application load with no network: registers the small service worker of `/accueil/` and keeps this page
 * (an empty shell: no name, no ticket) and its script files in the cache. The list of people is never here: it is in IndexedDB,
 * sealed with the PIN. Best effort and silent.
 */
export async function prepareDoorOffline(eventId: string): Promise<void> {
  if (!("serviceWorker" in navigator) || !("caches" in window)) return;
  try {
    await navigator.serviceWorker.register("/sw-accueil.js", { scope: "/accueil" });
    const path = `/accueil/${eventId}`;
    const response = await fetch(path, { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) return;
    const html = await response.clone().text();
    const pattern = /\/_next\/static\/[^"'\s)\\]+/g;
    const found = new Set(html.match(pattern) ?? []);
    for (const sheet of [...found].filter((p) => p.endsWith(".css"))) {
      const css = await fetch(sheet).then(
        (r) => (r.ok ? r.text() : ""),
        () => "",
      );
      for (const p of css.match(pattern) ?? []) found.add(p);
    }
    const cache = await caches.open(DOOR_CACHE);
    await cache.put(path, response);
    const known = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
    await Promise.all([...found].filter((p) => !known.has(p)).map((p) => cache.add(p).catch(() => undefined)));
  } catch {
    // Offline loading is a comfort, never a condition.
  }
}

/** Empties the door cache (sign-out, end of session). */
export async function forgetDoorCache(): Promise<void> {
  try {
    await caches.delete(DOOR_CACHE);
  } catch {
    // Nothing to forget.
  }
}
