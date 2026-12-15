import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/form-field";
import { sec_catalog } from "@/messages/sections/catalog";
import { activeFilterCount, type CatalogFilters } from "./filters";
import { availabilities } from "./types";

const messages = { catalog: sec_catalog } as const;

const t = messages.catalog.filters;

/**
 * Filters of the events list (S02). A plain GET form: works without JavaScript, the URL carries the filters (shareable,
 * back button friendly) and the page is rendered by the server. The less used filters hide in a native `<details>`.
 */
export function FiltersForm({ filters, sports }: { filters: CatalogFilters; sports: readonly string[] }) {
  const count = activeFilterCount(filters);
  const moreActive = Boolean(filters.city || filters.from || filters.to || filters.age !== null);
  return (
    <form
      method="get"
      action="/evenements"
      aria-label={t.label}
      className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4 shadow-soft-sm md:p-5"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto] lg:items-end">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="filtre-q" className="font-medium">
            {t.search}
          </label>
          <Input id="filtre-q" name="q" type="search" defaultValue={filters.q} maxLength={60} autoComplete="off" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="filtre-sport" className="font-medium">
            {t.sport}
          </label>
          <NativeSelect
            id="filtre-sport"
            name="sport"
            defaultValue={filters.sport}
            options={[{ value: "", label: t.allSports }, ...sports.map((sport) => ({ value: sport, label: sport }))]}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="filtre-dispo" className="font-medium">
            {t.availability}
          </label>
          <NativeSelect
            id="filtre-dispo"
            name="dispo"
            defaultValue={filters.availability}
            options={[
              { value: "", label: t.allAvailabilities },
              ...availabilities.map((value) => ({ value, label: messages.catalog.availability[value] })),
            ]}
          />
        </div>
        <Button type="submit" className="sm:col-span-2 lg:col-span-1">
          {t.apply}
        </Button>
      </div>

      <details open={moreActive} className="group">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-forest underline underline-offset-4">
          {t.toggle(count)}
        </summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="filtre-lieu" className="font-medium">
              {t.city}
            </label>
            <Input id="filtre-lieu" name="lieu" defaultValue={filters.city} maxLength={60} autoComplete="off" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="filtre-du" className="font-medium">
              {t.from}
            </label>
            <Input id="filtre-du" name="du" type="date" defaultValue={filters.from} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="filtre-au" className="font-medium">
              {t.to}
            </label>
            <Input id="filtre-au" name="au" type="date" defaultValue={filters.to} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="filtre-age" className="font-medium">
              {t.age}
            </label>
            <Input
              id="filtre-age"
              name="age"
              type="number"
              inputMode="numeric"
              min={0}
              max={99}
              defaultValue={filters.age ?? ""}
              aria-describedby="filtre-age-hint"
            />
            <p id="filtre-age-hint" className="text-sm text-muted">
              {t.ageHint}
            </p>
          </div>
        </div>
      </details>

      {count > 0 && (
        <div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/evenements">{t.reset}</Link>
          </Button>
        </div>
      )}
    </form>
  );
}
