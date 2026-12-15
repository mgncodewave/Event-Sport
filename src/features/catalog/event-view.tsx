import {
  CalendarDays,
  Clock,
  ExternalLink,
  FileText,
  HelpCircle,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Ticket,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatAgeRange } from "@/features/events/categories";
import { documentTypes, type DocumentRequirement, type DocumentType } from "@/features/events/status";
import { referenceDate } from "@/lib/age";
import { formatCalendarDate, formatDay, formatTime, librevilleDay } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import { sec_event } from "@/messages/sections/event";
import { sec_events } from "@/messages/sections/events";
import { sec_catalog } from "@/messages/sections/catalog";
import { availabilityOf, categoryAvailability, closingInstant, firstStart, fromPrice, seatsLeft } from "./availability";
import { AvailabilityBadge } from "./availability-badge";
import { countdownLabel } from "./countdown";
import { absoluteUrl, registrationPath, safeHttpsUrl, shareText, shortPath, whatsappShareUrl } from "./share";
import type { Availability, PublicCategory, PublicEvent, PublicEventDetail } from "./types";

const messages = { event: sec_event, events: sec_events, catalog: sec_catalog } as const;

const t = messages.event;
const tp = messages.events.preview;
const tc = messages.events.categories;

function SectionTitle({ id, icon: Icon, children }: { id: string; icon: typeof FileText; children: string }) {
  return (
    <h2 id={id} className="h-sub flex items-center gap-2">
      <Icon aria-hidden className="size-6 shrink-0 text-forest" />
      {children}
    </h2>
  );
}

/** Seats of a category: a bar (decorative) and the figures in words. */
function Seats({ category, now }: { category: PublicCategory; now: Date }) {
  const state = categoryAvailability(category, now);
  const text =
    state === "closed" ? t.places.closed : state === "full" ? t.places.full : t.places.left(category.remaining);
  const ratio = category.quota > 0 ? Math.min(category.taken / category.quota, 1) : 1;
  return (
    <div className="flex flex-col gap-1.5">
      <p className={state === "open" ? "font-bold text-green-ink" : "font-bold text-warning"}>{text}</p>
      <div aria-hidden className="h-2 overflow-hidden rounded-full bg-neutral-bg">
        <div className="h-full rounded-full bg-forest" style={{ width: `${Math.round(ratio * 100)}%` }} />
      </div>
      {category.quota > 0 && <p className="sr-only">{t.places.progress(category.taken, category.quota)}</p>}
    </div>
  );
}

function Categories({ event, now }: { event: PublicEvent; now: Date }) {
  const start = firstStart(event);
  const reference = start ? referenceDate(event.ageReferenceMode, librevilleDay(start)) : null;
  return (
    <section aria-labelledby="categories" className="flex flex-col gap-4">
      <SectionTitle id="categories" icon={Ticket}>
        {t.categoriesTitle}
      </SectionTitle>
      <p className="text-muted">
        {t.categoriesLead} {reference && t.ageReference(formatCalendarDate(reference))}
      </p>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {event.categories.map((category) => (
          <li
            key={category.id}
            className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-soft-sm md:p-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="text-lg font-bold break-words">{category.label}</h3>
              <p className="num-display text-3xl text-ink">
                {category.priceFcfa === 0 ? t.free : formatFcfa(category.priceFcfa)}
              </p>
            </div>
            <p className="text-sm text-muted">
              {[
                formatAgeRange(category.ageMin, category.ageMax),
                category.sex === "any" ? null : t.sexes[category.sex],
                category.level,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <Seats category={category} now={now} />
            {category.registrationDeadline && (
              <p className="flex items-center gap-1.5 text-sm text-muted">
                <Clock aria-hidden className="size-4 shrink-0" />
                {t.categoryDeadline(formatDay(new Date(category.registrationDeadline)))}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Documents of all the categories, merged: a type required for everyone, or only for minors. */
function documentLines(detail: PublicEventDetail): string[] {
  const merged = new Map<DocumentType, Exclude<DocumentRequirement, "none">>();
  for (const doc of detail.documents) {
    if (merged.get(doc.type) !== "all") merged.set(doc.type, doc.appliesTo);
  }
  return documentTypes
    .filter((type) => merged.has(type))
    .map((type) =>
      merged.get(type) === "minors"
        ? `${messages.events.documents.types[type]} (${t.documentsMinors})`
        : messages.events.documents.types[type],
    );
}

/** The registration card: state, countdown, call to action and sharing. First on a phone, sticky on a laptop. */
function RegistrationCard({ event, now, baseUrl }: { event: PublicEvent; now: Date; baseUrl: string }) {
  const availability = availabilityOf(event, now);
  const closing = closingInstant(event);
  const countdown = availability === "open" ? countdownLabel(closing, now) : null;
  const opens = event.registrationOpensAt ? new Date(event.registrationOpensAt) : null;
  const price = fromPrice(event, now);
  const left = seatsLeft(event, now);
  const shortUrl = absoluteUrl(shortPath(event.slug), baseUrl);
  const share = whatsappShareUrl(shareText(event, shortUrl));

  const cta: Record<Availability, string> = {
    open: t.cta.register,
    full: t.cta.full,
    soon: t.cta.soon,
    closed: t.cta.closed,
  };

  return (
    <aside
      aria-label={t.summaryLabel}
      className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5 shadow-soft md:p-6 lg:sticky lg:top-6"
    >
      <div className="flex flex-wrap items-center gap-2">
        <AvailabilityBadge availability={availability} />
      </div>
      {price !== null && (
        <p>
          <span className="text-sm text-muted">{messages.catalog.card.from}</span>
          <span className="num-display block text-5xl text-ink">{price === 0 ? t.free : formatFcfa(price)}</span>
        </p>
      )}
      {availability === "open" && <p className="font-bold text-green-ink">{t.places.left(left)}</p>}
      {countdown && <p className="font-medium">{countdown}</p>}
      {availability === "soon" && opens && <p className="font-medium">{t.opensOn(formatDay(opens))}</p>}
      {availability === "closed" && closing && <p className="text-muted">{t.closedOn(formatDay(closing))}</p>}
      {availability === "open" && closing && !countdown && (
        <p className="text-muted">{t.closesOn(formatDay(closing))}</p>
      )}

      {availability === "open" ? (
        <Button asChild block>
          <Link href={registrationPath(event.slug)}>{cta.open}</Link>
        </Button>
      ) : (
        <Button block disabled>
          {cta[availability]}
        </Button>
      )}

      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <p className="font-bold">{t.share.title}</p>
        <Button asChild variant="secondary" size="sm" block>
          <a href={share} target="_blank" rel="noopener noreferrer">
            <MessageCircle aria-hidden className="size-4" />
            {t.share.whatsapp}
          </a>
        </Button>
        <p className="text-sm text-muted">
          {t.share.shortLink} : <span className="font-medium break-all text-ink">{shortUrl}</span>
        </p>
      </div>
    </aside>
  );
}

/** S03 Page événement: everything a visitor needs to decide, in reading order. Plain server markup (no client JS). */
export function EventView({
  event,
  detail,
  now,
  baseUrl,
}: {
  event: PublicEvent;
  detail: PublicEventDetail;
  now: Date;
  baseUrl: string;
}) {
  const mapUrl = safeHttpsUrl(event.venueMapUrl);
  const documents = documentLines(detail);
  const refund = event.refund;
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-10">
      <div className="order-2 flex min-w-0 flex-col gap-10 lg:order-1">
        <section aria-labelledby="dates" className="flex flex-col gap-4">
          <SectionTitle id="dates" icon={CalendarDays}>
            {t.datesTitle}
          </SectionTitle>
          {event.sessions.length === 0 ? (
            <p className="text-muted">{messages.catalog.card.datesToCome}</p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {event.sessions.map((session) => {
                const starts = new Date(session.startsAt);
                const ends = new Date(session.endsAt);
                return (
                  <li key={session.id} className="rounded-field border border-line bg-surface p-4">
                    <p className="font-bold break-words">{session.name}</p>
                    <p>{formatDay(starts)}</p>
                    <p className="text-muted">{t.sessionTime(formatTime(starts), formatTime(ends))}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="lieu" className="flex flex-col gap-3">
          <SectionTitle id="lieu" icon={MapPin}>
            {t.venueTitle}
          </SectionTitle>
          <p className="break-words">{event.venue || t.venueMissing}</p>
          {mapUrl && (
            <div>
              <Button asChild variant="secondary" size="sm">
                <a href={mapUrl} target="_blank" rel="noopener noreferrer">
                  {t.directions}
                  <ExternalLink aria-hidden className="size-4" />
                  <span className="sr-only"> {t.newTab}</span>
                </a>
              </Button>
            </div>
          )}
        </section>

        {event.description && (
          <section aria-labelledby="apropos" className="flex flex-col gap-3">
            <h2 id="apropos" className="h-sub">
              {t.aboutTitle}
            </h2>
            <p className="max-w-prose break-words whitespace-pre-line">{event.description}</p>
          </section>
        )}

        <Categories event={event} now={now} />

        <section aria-labelledby="documents" className="flex flex-col gap-3">
          <SectionTitle id="documents" icon={FileText}>
            {t.documentsTitle}
          </SectionTitle>
          {documents.length === 0 ? (
            <p className="text-muted">{t.documentsNone}</p>
          ) : (
            <>
              <p className="text-muted">{t.documentsLead}</p>
              <ul className="flex list-disc flex-col gap-1 pl-5">
                {documents.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section aria-labelledby="remboursement" className="flex flex-col gap-2">
          <SectionTitle id="remboursement" icon={Wallet}>
            {t.refundTitle}
          </SectionTitle>
          <p>{tp.refundCancelled}</p>
          <p>{tp.refundBefore(refund.cutoffDays, tc.refundRules[refund.beforeCutoff])}</p>
          <p>{tp.refundAfter(refund.cutoffDays, tc.refundRules[refund.afterCutoff])}</p>
          {refund.medicalException && <p>{tp.refundMedical}</p>}
        </section>

        <section aria-labelledby="reglement" className="flex flex-col gap-3">
          <SectionTitle id="reglement" icon={ShieldCheck}>
            {t.rulesTitle}
          </SectionTitle>
          {detail.rules ? (
            <details className="rounded-field border border-line bg-surface p-4">
              <summary className="min-h-11 cursor-pointer py-2 font-medium">
                {t.rulesOpen(detail.rules.version)}
              </summary>
              <p className="mt-2 max-w-prose break-words whitespace-pre-line">{detail.rules.body}</p>
            </details>
          ) : (
            <p className="text-muted">{t.rulesMissing}</p>
          )}
        </section>

        <section aria-labelledby="faq" className="flex flex-col gap-3">
          <SectionTitle id="faq" icon={HelpCircle}>
            {t.faqTitle}
          </SectionTitle>
          <div className="flex flex-col gap-2">
            {t.faq.map((item) => (
              <details key={item.question} className="rounded-field border border-line bg-surface p-4">
                <summary className="min-h-11 cursor-pointer py-2 font-medium">{item.question}</summary>
                <p className="mt-2 max-w-prose">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>
      </div>

      <div className="order-1 lg:order-2">
        <RegistrationCard event={event} now={now} baseUrl={baseUrl} />
      </div>
    </div>
  );
}
