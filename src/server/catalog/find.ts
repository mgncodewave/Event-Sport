import "server-only";
import { cache } from "react";
import { isSlug } from "@/features/catalog/share";
import type { PublicEvent } from "@/features/catalog/types";
import { loadCatalog } from "./queries";

/**
 * A published event by slug, or null. A slug that cannot exist is never looked up (no query for junk input), and
 * the lookup reads the shared catalog entry, so a request for an unknown slug costs no database call of its own.
 * `cache` shares the result between `generateMetadata` and the page of the same request.
 */
export const findPublicEvent = cache(async (slug: string): Promise<PublicEvent | null> => {
  if (!isSlug(slug)) return null;
  const events = await loadCatalog();
  return events.find((event) => event.slug === slug) ?? null;
});
