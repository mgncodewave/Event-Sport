import type { Metadata } from "next";
import { ChevronLeft, ChevronRight, CloudOff, SearchX } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PublicShell } from "@/components/app/public-shell";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/layout";
import { EventCard } from "@/features/catalog/event-card";
import { FiltersForm } from "@/features/catalog/filters-form";
import {
  activeFilterCount,
  filterEvents,
  listSports,
  paginate,
  parseFilters,
  sortEvents,
  toSearchString,
} from "@/features/catalog/filters";
import { log } from "@/lib/log";
import type { PublicEvent } from "@/features/catalog/types";
import { loadCatalog } from "@/server/catalog/queries";
import { sec_catalog } from "@/messages/sections/catalog";

const messages = { catalog: sec_catalog } as const;

const t = messages.catalog;

export const metadata: Metadata = {
  title: t.title,
  description: t.metaDescription,
  alternates: { canonical: "/evenements" },
};

/** S02 Liste des événements: filters in the URL, rendered by the server, nine per page. */
export default function EventsPage({ searchParams }: PageProps<"/evenements">) {
  return (
    <PublicShell current="events" title={t.title} lead={t.lead}>
      <Suspense fallback={<ListFallback />}>
        <EventList searchParams={searchParams} />
      </Suspense>
    </PublicShell>
  );
}

function ListFallback() {
  return (
    <div aria-hidden className="flex flex-col gap-6">
      <Skeleton className="h-44" />
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-44" />
        ))}
      </div>
    </div>
  );
}

async function EventList({ searchParams }: { searchParams: PageProps<"/evenements">["searchParams"] }) {
  await connection(); // the database and the clock are read at request time only, never while building the site
  const filters = parseFilters(await searchParams);
  let events: PublicEvent[];
  try {
    events = await loadCatalog();
  } catch (error) {
    // A failed read must not turn the page into an error screen: say so, keep the filters, offer to try again.
    log.error("catalog_unavailable", { reason: error instanceof Error ? error.message.slice(0, 60) : "unknown" });
    return (
      <>
        <FiltersForm filters={filters} sports={[]} />
        <div role="alert">
          <EmptyState
            icon={CloudOff}
            title={t.loadFailed.title}
            description={t.loadFailed.description}
            action={
              <Button asChild>
                <Link href={`/evenements${toSearchString(filters)}`}>{t.loadFailed.retry}</Link>
              </Button>
            }
          />
        </div>
      </>
    );
  }
  const now = new Date();
  const matching = sortEvents(filterEvents(events, filters, now), now);
  const page = paginate(matching, filters.page);
  const filtered = activeFilterCount(filters) > 0;

  return (
    <>
      <FiltersForm filters={filters} sports={listSports(events)} />

      <p role="status" className="font-medium text-muted">
        {t.results(page.total)}
      </p>

      {page.total === 0 ? (
        <EmptyState
          icon={SearchX}
          title={filtered ? t.emptyFiltered.title : t.emptyAll.title}
          description={filtered ? t.emptyFiltered.description : t.emptyAll.description}
          action={
            filtered ? (
              <Button asChild>
                <Link href="/evenements">{t.emptyFiltered.reset}</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul aria-label={t.title} className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {page.items.map((event) => (
            <EventCard key={event.id} event={event} now={now} />
          ))}
        </ul>
      )}

      {page.pages > 1 && (
        <nav aria-label={t.pagination.label} className="flex flex-wrap items-center justify-between gap-3">
          {page.page > 1 ? (
            <Button asChild variant="secondary" size="sm">
              <Link href={`/evenements${toSearchString(filters, { page: page.page - 1 })}`} rel="prev">
                <ChevronLeft aria-hidden className="size-4" />
                {t.pagination.previous}
              </Link>
            </Button>
          ) : (
            <span />
          )}
          <p className="font-medium">{t.pagination.page(page.page, page.pages)}</p>
          {page.page < page.pages ? (
            <Button asChild variant="secondary" size="sm">
              <Link href={`/evenements${toSearchString(filters, { page: page.page + 1 })}`} rel="next">
                {t.pagination.next}
                <ChevronRight aria-hidden className="size-4" />
              </Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
