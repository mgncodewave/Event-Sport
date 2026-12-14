import type { Metadata } from "next";
import { AlertTriangle, CalendarDays, CheckCircle2, Layers, Ticket, Users } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/layout";
import { StatTile } from "@/components/ui/stat-tile";
import { EventStatusBadge, RegistrationBadge } from "@/features/events/event-badges";
import { EventActions } from "@/features/events/event-actions";
import { formatAgeRange } from "@/features/events/categories";
import { blockerStep, isPublishBlocker } from "@/features/events/status";
import { formatDay, formatDayTime } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import { loadEvent } from "@/server/events/queries";
import {
  canCreateEvents,
  canManageEvent,
  canReviewDocuments,
  canSeeMoney,
  canUseDesk,
  guardStaffPage,
  READ_ROLES,
} from "@/server/events/page-guard";
import { messages } from "@/messages/fr";

const t = messages.events;
export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

/** One event: checklist, summary and life-cycle actions. */
export default async function EventDetailPage({ params }: PageProps<"/staff/evenements/[id]">) {
  const { id } = await params;
  const context = await guardStaffPage(READ_ROLES, { eventId: id });
  const detail = await loadEvent(context.supabase, id);
  if (!detail) notFound();

  const { event, sessions, categories, rules, blockers, registration } = detail;
  const canManage = canManageEvent(context, id);
  const canReview = canReviewDocuments(context, id);
  const canDesk = canUseDesk(context, id);
  const canMoney = canSeeMoney(context, id);
  const prices = categories.map((c) => c.price_fcfa);
  const places = categories.reduce((sum, c) => sum + c.quota, 0);
  const priceRange =
    prices.length === 0
      ? "—"
      : Math.min(...prices) === Math.max(...prices)
        ? prices[0] === 0
          ? t.preview.free
          : formatFcfa(prices[0])
        : `${Math.min(...prices) === 0 ? t.preview.free : formatFcfa(Math.min(...prices))} – ${formatFcfa(Math.max(...prices))}`;
  const showChecklist = event.status === "draft" || event.status === "private" || event.status === "closed";

  return (
    <StaffShell
      title={event.name}
      back={{ href: "/staff/evenements", label: t.back }}
      badges={
        <>
          <EventStatusBadge status={event.status} />
          {event.status !== "draft" && <RegistrationBadge state={registration} />}
        </>
      }
    >
      {event.status === "cancelled" && event.cancelled_at && (
        <p role="note" className="rounded-field bg-danger-bg px-4 py-3 font-medium text-danger">
          {t.detail.cancelled} {t.detail.cancelledAt} {formatDay(new Date(event.cancelled_at))}.
        </p>
      )}

      <div className="@container">
        <ul aria-label={t.detail.statsLabel} className="grid grid-cols-2 gap-3 sm:gap-(--space-stack) @3xl:grid-cols-4">
          <StatTile
            label={t.detail.stats.sessions}
            value={sessions.length}
            icon={CalendarDays}
            color="var(--color-forest)"
          />
          <StatTile
            label={t.detail.stats.categories}
            value={categories.length}
            icon={Layers}
            color="var(--color-green)"
          />
          <StatTile label={t.detail.stats.places} value={places} icon={Users} color="var(--color-coral)" />
          <StatTile label={t.detail.stats.prices} value={priceRange} icon={Ticket} color="var(--color-ink)" compact />
        </ul>
      </div>

      <div className="@container">
        <div className="grid grid-cols-1 gap-(--space-stack) @3xl:grid-cols-2">
          {showChecklist && (
            <Card>
              <h2 className="h-sub mb-3">{t.detail.checklistTitle}</h2>
              {blockers.length === 0 ? (
                <p className="flex items-center gap-2 font-medium text-green-ink">
                  <CheckCircle2 aria-hidden className="size-5 shrink-0" />
                  {t.detail.checklistReady}
                </p>
              ) : (
                <>
                  <p className="mb-3 text-muted">{t.detail.checklistBlocked}</p>
                  <ul className="flex flex-col gap-2">
                    {blockers.map((blocker) => (
                      <li key={blocker} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <AlertTriangle aria-hidden className="size-5 shrink-0 text-warning" />
                        <span>{t.detail.blockers[blocker as keyof typeof t.detail.blockers] ?? blocker}</span>
                        {canManage && isPublishBlocker(blocker) && (
                          <Link
                            href={`/staff/evenements/${id}/modifier?etape=${blockerStep[blocker]}`}
                            className="text-forest underline"
                          >
                            {t.detail.fix}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
          )}

          <Card className={showChecklist ? undefined : "@3xl:col-span-2"}>
            <h2 className="h-sub mb-3">{t.detail.actionsTitle}</h2>
            <div className="flex flex-col gap-4">
              <div className="grid gap-3 sm:flex sm:flex-wrap">
                {canManage && event.status !== "cancelled" && (
                  <Button asChild variant="secondary" className="w-full max-sm:px-3 max-sm:text-sm sm:w-auto">
                    <Link href={`/staff/evenements/${id}/modifier`}>{t.detail.edit}</Link>
                  </Button>
                )}
                <Button asChild variant="secondary" className="w-full max-sm:px-3 max-sm:text-sm sm:w-auto">
                  <Link href={`/staff/evenements/${id}/apercu`}>{t.detail.preview}</Link>
                </Button>
                {canManage && (
                  <Button asChild variant="secondary" className="w-full max-sm:px-3 max-sm:text-sm sm:w-auto">
                    <Link href={`/staff/evenements/${id}/equipe`}>{t.detail.team}</Link>
                  </Button>
                )}
                {canReview && (
                  <Button asChild variant="secondary" className="w-full max-sm:px-3 max-sm:text-sm sm:w-auto">
                    <Link href={`/staff/evenements/${id}/documents`}>{t.detail.documents}</Link>
                  </Button>
                )}
                {canDesk && (
                  <Button asChild variant="secondary" className="w-full max-sm:px-3 max-sm:text-sm sm:w-auto">
                    <Link href={`/staff/evenements/${id}/guichet`}>{t.detail.desk}</Link>
                  </Button>
                )}
                {canManage && (
                  <Button asChild variant="secondary" className="w-full max-sm:px-3 max-sm:text-sm sm:w-auto">
                    <Link href={`/staff/evenements/${id}/accueil`}>{messages.checkinAdmin.nav}</Link>
                  </Button>
                )}
                {canManage && (
                  <Button asChild variant="secondary" className="w-full max-sm:px-3 max-sm:text-sm sm:w-auto">
                    <Link href={`/staff/evenements/${id}/participants`}>{messages.participantsAdmin.nav}</Link>
                  </Button>
                )}
                <Button asChild variant="secondary" className="w-full max-sm:px-3 max-sm:text-sm sm:w-auto">
                  <Link href={`/staff/evenements/${id}/risques`}>{messages.risksAdmin.nav}</Link>
                </Button>
                {canMoney && (
                  <Button asChild variant="secondary" className="w-full max-sm:px-3 max-sm:text-sm sm:w-auto">
                    <Link href={`/staff/evenements/${id}/paiements`}>{t.detail.payments}</Link>
                  </Button>
                )}
                {(canMoney || canManage) && (
                  <Button asChild variant="secondary" className="w-full max-sm:px-3 max-sm:text-sm sm:w-auto">
                    <Link href={`/staff/evenements/${id}/paiements-manuels`}>Paiements manuels</Link>
                  </Button>
                )}
              </div>
              <EventActions
                eventId={id}
                name={event.name}
                status={event.status}
                blockers={blockers}
                canManage={canManage}
                canCreate={canCreateEvents(context)}
              />
            </div>
          </Card>
        </div>
      </div>

      <Card>
        <h2 className="h-sub mb-4">{t.detail.summaryTitle}</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Item label={t.detail.publicLink}>
            <span className="font-mono break-all">/e/{event.slug}</span>
          </Item>
          <Item label={t.info.sport}>{event.sport}</Item>
          <Item label={t.detail.venueLabel}>{event.venue || t.detail.notSet}</Item>
          <Item label={t.detail.datesLabel}>
            {sessions.length === 0 ? (
              t.detail.notSet
            ) : (
              <ul>
                {sessions.map((s) => (
                  <li key={s.id}>
                    {s.name} : {formatDayTime(new Date(s.starts_at))}
                  </li>
                ))}
              </ul>
            )}
          </Item>
          <Item label={t.detail.categoriesLabel}>
            {categories.length === 0 ? (
              t.detail.notSet
            ) : (
              <ul>
                {categories.map((c) => (
                  <li key={c.id}>
                    {c.label} ({formatAgeRange(c.age_min, c.age_max)}) :{" "}
                    {c.price_fcfa === 0 ? t.preview.free : formatFcfa(c.price_fcfa)}
                  </li>
                ))}
              </ul>
            )}
            {prices.length > 1 && <span className="sr-only">{prices.length}</span>}
          </Item>
          <Item label={t.detail.rulesLabel}>{rules ? t.detail.rulesVersion(rules.version) : t.detail.notSet}</Item>
        </dl>
      </Card>
    </StaffShell>
  );
}
