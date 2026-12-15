import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { absoluteUrl, eventPath } from "@/features/catalog/share";
import { publicEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { loadCatalog } from "@/server/catalog/queries";

/** Public pages for search engines: home, list, legal pages and every published event. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection(); // reads the database: never built ahead of time
  const base = publicEnv().NEXT_PUBLIC_APP_URL;
  // Without the database the sitemap still lists the fixed pages: a search engine gets an answer, not an error.
  const events = await loadCatalog().catch((error: unknown) => {
    log.error("sitemap_catalog_unavailable", {
      reason: error instanceof Error ? error.message.slice(0, 60) : "unknown",
    });
    return [];
  });
  return [
    { url: absoluteUrl("/", base), changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/evenements", base), changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/aide", base), changeFrequency: "monthly", priority: 0.5 },
    ...events.map((event) => ({
      url: absoluteUrl(eventPath(event.slug), base),
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    { url: absoluteUrl("/mentions-legales", base), changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/confidentialite", base), changeFrequency: "yearly", priority: 0.2 },
  ];
}
