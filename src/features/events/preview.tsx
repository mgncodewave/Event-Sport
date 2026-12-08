import { CalendarDays, ExternalLink, FileText, MapPin, ShieldCheck, Ticket } from "lucide-react";
import { TricolorRule } from "@/components/ui/layout";
import { formatDay, fromLibrevilleWallTime, isWallTime } from "@/lib/dates";
import { formatFcfa, parseFcfa } from "@/lib/money";
import { messages } from "@/messages/fr";
import { formatAgeRange } from "./categories";
import { EventStatusBadge, RegistrationBadge } from "./event-badges";
import type { CategoryRow, DocumentRow, EventRow, SessionRow } from "./payloads";
import { toCategoriesValues, toInfoValues, toRulesValues } from "./payloads";
import {
  documentTypes,
  type CategorySex,
  type DocumentRequirement,
  type DocumentType,
  type EventStatus,
  type RegistrationState,
} from "./status";
import type { CategoriesValues, InfoValues, RulesValues } from "./types";

const t = messages.events;

/**
 * What the public page of an event will show. Built from form values (live preview in S20, tolerant of
 * half-filled fields) or from saved rows (preview page). P04 reuses `EventPreview` for the real page.
 */
export interface PreviewModel {
  name: string;
  sport: string;
  description: string;
  venue: string;
  venueMapUrl: string;
  sessions: { name: string; start: string; end: string }[];
  opensAt: string;
  closesAt: string;
  categories: {
    key: string;
    label: string;
    ageMin: number | null;
    ageMax: number | null;
    sex: CategorySex;
    level: string;
    price: number | null;
    quota: number | null;
    documents: Partial<Record<DocumentType, Exclude<DocumentRequirement, "none">>>;
  }[];
  rules: string;
  refund: { cutoffDays: number | null; before: string; after: string; medical: boolean };
  status: EventStatus;
  registration: RegistrationState;
}

const wholeNumber = (value: string): number | null => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : null);

export function previewFromValues(
  info: InfoValues,
  categories: CategoriesValues,
  rules: RulesValues,
  context: { status: EventStatus; registration: RegistrationState },
): PreviewModel {
  return {
    name: info.name.trim(),
    sport: info.sport.trim(),
    description: info.description.trim(),
    venue: info.venue.trim(),
    venueMapUrl: info.venueMapUrl.trim(),
    sessions: info.sessions.map((s) => ({ name: s.name.trim(), start: s.startsAt, end: s.endsAt })),
    opensAt: info.registrationOpensAt,
    closesAt: info.registrationClosesAt,
    categories: categories.categories.map((c) => ({
      key: c.key,
      label: c.label.trim(),
      ageMin: wholeNumber(c.ageMin),
      ageMax: wholeNumber(c.ageMax),
      sex: c.sex,
      level: c.level.trim(),
      price: parseFcfa(c.price),
      quota: wholeNumber(c.quota),
      documents: Object.fromEntries(
        documentTypes.flatMap((type) => (c.documents[type] === "none" ? [] : [[type, c.documents[type]]])),
      ),
    })),
    rules: rules.body.trim(),
    refund: {
      cutoffDays: wholeNumber(categories.refundCutoffDays),
      before: t.categories.refundRules[categories.refundBeforeCutoff],
      after: t.categories.refundRules[categories.refundAfterCutoff],
      medical: categories.refundMedicalException,
    },
    ...context,
  };
}

export function previewFromRows(data: {
  event: EventRow;
  sessions: SessionRow[];
  categories: CategoryRow[];
  documents: DocumentRow[];
  rules: { body: string } | null;
  status: EventStatus;
  registration: RegistrationState;
}): PreviewModel {
  return previewFromValues(
    toInfoValues(data.event, data.sessions),
    toCategoriesValues(data.event, data.categories, data.documents),
    toRulesValues(data.rules?.body ?? null),
    { status: data.status, registration: data.registration },
  );
}

function sessionLabel(start: string, end: string): string | null {
  if (!isWallTime(start)) return null;
  const day = formatDay(fromLibrevilleWallTime(start));
  const from = start.slice(11);
  if (!isWallTime(end)) return `${day} · ${from}`;
  const sameDay = start.slice(0, 10) === end.slice(0, 10);
  return sameDay
    ? `${day} · ${from} à ${end.slice(11)}`
    : `${day} ${from} → ${formatDay(fromLibrevilleWallTime(end))} ${end.slice(11)}`;
}

function windowLabel(opens: string, closes: string): string | null {
  const when = (value: string) => `${formatDay(fromLibrevilleWallTime(value))} à ${value.slice(11)}`;
  if (isWallTime(opens) && isWallTime(closes)) return `Du ${when(opens)} au ${when(closes)}`;
  if (isWallTime(closes)) return `Jusqu’au ${when(closes)}`;
  if (isWallTime(opens)) return `À partir du ${when(opens)}`;
  return null;
}

function Missing({ children }: { children: string }) {
  return <span className="text-muted italic">{children}</span>;
}

/** Public page of an event as the visitor will see it. Static markup: usable on the server and the client. */
export function EventPreview({ model, idPrefix = "preview" }: { model: PreviewModel; idPrefix?: string }) {
  const windowText = windowLabel(model.opensAt, model.closesAt);
  const sessions = model.sessions.filter((s) => s.name || s.start);
  return (
    <article
      aria-label={t.preview.title}
      className="overflow-hidden rounded-card border border-line bg-surface shadow-soft-sm"
    >
      <header className="bg-ink px-5 py-6 text-paper">
        <div className="flex flex-wrap items-center gap-2">
          <EventStatusBadge status={model.status} />
          {model.status !== "draft" && <RegistrationBadge state={model.registration} />}
          {model.sport && (
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs leading-6 font-bold">{model.sport}</span>
          )}
        </div>
        <h2 className="h-section mt-3 text-white">{model.name || <Missing>{t.preview.nameMissing}</Missing>}</h2>
        <TricolorRule />
      </header>

      <div className="flex flex-col gap-5 px-5 py-5">
        {model.status === "draft" && <p className="text-sm text-muted">{t.preview.notPublished}</p>}

        <section aria-label={t.info.sessionsTitle} className="flex flex-col gap-2">
          <p className="flex items-start gap-2">
            <CalendarDays aria-hidden className="mt-0.5 size-5 shrink-0 text-forest" />
            {sessions.length === 0 ? (
              <Missing>{t.preview.datesMissing}</Missing>
            ) : (
              <span className="flex flex-col">
                {sessions.map((s, index) => (
                  <span key={`${s.name}-${index}`}>
                    {s.name && <strong>{s.name} : </strong>}
                    {sessionLabel(s.start, s.end) ?? <Missing>{t.preview.datesMissing}</Missing>}
                  </span>
                ))}
              </span>
            )}
          </p>
          <p className="flex items-start gap-2">
            <MapPin aria-hidden className="mt-0.5 size-5 shrink-0 text-forest" />
            <span>
              {model.venue || <Missing>{t.preview.venueMissing}</Missing>}
              {model.venueMapUrl && (
                <>
                  {" "}
                  <a
                    href={model.venueMapUrl}
                    className="inline-flex items-center gap-1 text-forest underline"
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    {t.info.venueMapUrl}
                    <ExternalLink aria-hidden className="size-3.5" />
                  </a>
                </>
              )}
            </span>
          </p>
          {windowText && (
            <p className="flex items-start gap-2 text-sm text-muted">
              <Ticket aria-hidden className="mt-0.5 size-4 shrink-0" />
              {windowText}
            </p>
          )}
        </section>

        {model.description && <p className="whitespace-pre-line">{model.description}</p>}

        <section aria-labelledby={`${idPrefix}-categories`} className="flex flex-col gap-3">
          <h3 id={`${idPrefix}-categories`} className="h-sub">
            {t.preview.categoriesTitle}
          </h3>
          {model.categories.length === 0 ? (
            <p className="text-muted">{t.preview.categoriesMissing}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {model.categories.map((c) => (
                <li key={c.key} className="rounded-field border border-line p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <strong>{c.label || <Missing>{t.preview.nameMissing}</Missing>}</strong>
                    <span className="font-bold tabular-nums">
                      {c.price === null ? "…" : c.price === 0 ? t.preview.free : formatFcfa(c.price)}
                    </span>
                  </div>
                  <p className="text-sm text-muted">
                    {[
                      c.ageMin === null ? null : formatAgeRange(c.ageMin, c.ageMax),
                      c.sex === "any" ? null : t.categories.sexes[c.sex],
                      c.level || null,
                      c.quota === null ? null : t.preview.places(c.quota),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {Object.keys(c.documents).length > 0 && (
                    <p className="mt-1 flex items-start gap-1.5 text-sm">
                      <FileText aria-hidden className="mt-0.5 size-4 shrink-0 text-forest" />
                      <span>
                        {documentTypes
                          .filter((type) => c.documents[type])
                          .map(
                            (type) =>
                              `${t.documents.types[type]}${c.documents[type] === "minors" ? ` (${t.documents.requirement.minors.toLowerCase()})` : ""}`,
                          )
                          .join(", ")}
                      </span>
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby={`${idPrefix}-refund`} className="flex flex-col gap-1 text-sm">
          <h3 id={`${idPrefix}-refund`} className="h-sub text-base">
            {t.preview.refundTitle}
          </h3>
          <p>{t.preview.refundCancelled}</p>
          {model.refund.cutoffDays !== null && (
            <>
              <p>{t.preview.refundBefore(model.refund.cutoffDays, model.refund.before)}</p>
              <p>{t.preview.refundAfter(model.refund.cutoffDays, model.refund.after)}</p>
            </>
          )}
          {model.refund.medical && <p>{t.preview.refundMedical}</p>}
        </section>

        <section aria-labelledby={`${idPrefix}-rules`} className="flex flex-col gap-2">
          <h3 id={`${idPrefix}-rules`} className="h-sub text-base">
            <ShieldCheck aria-hidden className="mr-1.5 inline size-5 align-text-bottom text-forest" />
            {t.preview.rulesTitle}
          </h3>
          {model.rules ? (
            <details className="rounded-field border border-line p-3">
              <summary className="min-h-11 cursor-pointer font-medium">{t.rules.body}</summary>
              <p className="mt-2 text-sm whitespace-pre-line">{model.rules}</p>
            </details>
          ) : (
            <p className="text-muted">{t.preview.rulesMissing}</p>
          )}
        </section>

        <div>
          <span
            aria-disabled="true"
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-lime px-6 font-bold text-night opacity-45"
          >
            {t.preview.cta}
          </span>
          <p className="mt-1 text-sm text-muted">{t.preview.ctaNote}</p>
        </div>
      </div>
    </article>
  );
}
