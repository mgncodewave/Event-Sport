import { CalendarClock, CalendarDays, ChevronRight, DoorOpen, Layers, PencilLine, Plus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { Donut } from "@/components/ui/donut";
import { Card } from "@/components/ui/layout";
import { Stadium } from "@/components/ui/stadium";
import { EventStatusBadge, RegistrationBadge } from "@/features/events/event-badges";
import { SignOutButtons } from "@/features/auth/profile-forms";
import { dayAndMonth, daysUntil, formatDay } from "@/lib/dates";
import type { AppRole } from "@/lib/session-policy";
import type { EventListItem } from "@/server/events/queries";
import { messages } from "@/messages/fr";

const t = messages.staff;

const statusColor = {
  public: "var(--color-green)",
  draft: "var(--color-gold)",
  private: "var(--color-royal)",
  closed: "var(--color-navy)",
  cancelled: "var(--color-danger)",
} as const;

/** Staff console home: next event, split by status, key figures, shortcuts. Pure display, data comes from the page. */
export function StaffDashboard({
  events,
  roles,
  canCreate,
  now,
}: {
  events: EventListItem[];
  roles: { key: string; role: AppRole }[];
  canCreate: boolean;
  now: Date;
}) {
  const upcoming = events
    .filter((e) => e.firstStart && new Date(e.firstStart) >= now && e.status !== "cancelled" && e.status !== "closed")
    .sort((a, b) => (a.firstStart ?? "").localeCompare(b.firstStart ?? ""));
  const next = upcoming[0] ?? null;
  const nextStart = next?.firstStart ? new Date(next.firstStart) : null;
  const nextStub = nextStart ? dayAndMonth(nextStart) : null;

  const agenda = upcoming.slice(1, 5);
  const kpis: { key: keyof typeof t.dashboard.kpi; value: number; icon: LucideIcon; color: string }[] = [
    { key: "events", value: events.length, icon: Layers, color: "var(--color-royal)" },
    {
      key: "open",
      value: events.filter((e) => e.registration === "open").length,
      icon: DoorOpen,
      color: "var(--color-green)",
    },
    { key: "upcoming", value: upcoming.length, icon: CalendarDays, color: "var(--color-gold)" },
    {
      key: "drafts",
      value: events.filter((e) => e.status === "draft").length,
      icon: PencilLine,
      color: "var(--color-navy)",
    },
  ];

  const slices = (["public", "draft", "private", "closed", "cancelled"] as const).map((status) => ({
    label: messages.events.status[status],
    value: events.filter((e) => e.status === status).length,
    color: statusColor[status],
  }));

  return (
    <StaffShell title={t.homeTitle} lead={t.homeLead}>
      <Stadium className="rounded-card p-5 shadow-soft sm:p-7 lg:p-8">
        <p className="mb-5 flex items-center gap-2 text-sm font-semibold text-white/85">
          <CalendarClock aria-hidden className="size-4" />
          {t.dashboard.nextTitle}
        </p>
        {next && nextStart && nextStub ? (
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between md:gap-8">
            <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
              <div aria-hidden className="glass flex w-24 shrink-0 flex-col items-center justify-center px-2 py-4">
                <span className="num-display text-6xl">{nextStub.day}</span>
                <span className="text-sm font-bold uppercase">{nextStub.month}</span>
              </div>
              <div className="min-w-0">
                <h2 className="h-sub md:text-2xl">{next.name}</h2>
                <p className="mt-1 text-white/85 first-letter:uppercase">{formatDay(nextStart)}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <EventStatusBadge status={next.status} />
                  <RegistrationBadge state={next.registration} />
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-3 md:items-end">
              <p className="num-display text-5xl whitespace-nowrap text-gold md:text-6xl">
                {t.dashboard.daysLeft(Math.max(daysUntil(nextStart, now), 0))}
              </p>
              <Button asChild>
                <Link href={`/staff/evenements/${next.id}`}>{t.dashboard.open}</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <h2 className="h-sub md:text-2xl">{t.dashboard.nextNone}</h2>
            <p className="max-w-md text-white/85">{t.dashboard.nextNoneHint}</p>
            {canCreate && (
              <Button asChild className="self-start">
                <Link href="/staff/evenements/nouveau">{messages.events.list.create}</Link>
              </Button>
            )}
          </div>
        )}
      </Stadium>

      <ul aria-label={t.dashboard.kpiLabel} className="grid grid-cols-2 gap-3 sm:gap-(--space-stack) lg:grid-cols-4">
        {kpis.map(({ key, value, icon: Icon, color }) => (
          <li
            key={key}
            className="relative overflow-hidden rounded-card border border-line bg-white p-4 pt-5 shadow-soft-sm md:p-5 md:pt-6"
          >
            <span aria-hidden className="absolute inset-x-0 top-0 h-1.5" style={{ background: color }} />
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm leading-snug font-semibold text-muted">{t.dashboard.kpi[key]}</p>
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center rounded-full text-navy"
                style={{ background: `color-mix(in srgb, ${color} 16%, white)` }}
              >
                <Icon className="size-[1.1rem]" />
              </span>
            </div>
            <p className="num-display mt-3 text-5xl text-navy md:text-6xl">{value}</p>
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-1 gap-(--space-stack) lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {agenda.length > 0 ? (
          <Card className="flex flex-col gap-2">
            <h2 className="h-sub mb-1">{t.dashboard.agendaTitle}</h2>
            <ul className="-mx-2 flex flex-col divide-y divide-line">
              {agenda.map((event) => {
                const start = new Date(event.firstStart as string);
                const stub = dayAndMonth(start);
                return (
                  <li key={event.id}>
                    <Link
                      href={`/staff/evenements/${event.id}`}
                      className="group flex min-h-16 items-center gap-4 rounded-field px-2 py-3 transition-colors hover:bg-mist/70"
                    >
                      <span
                        aria-hidden
                        className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-navy py-2 text-white"
                      >
                        <span className="num-display text-3xl">{stub.day}</span>
                        <span className="text-[11px] font-bold tracking-wide text-gold uppercase">{stub.month}</span>
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="font-bold text-navy">{event.name}</span>
                        <span className="text-sm text-muted">
                          {t.dashboard.daysLeft(Math.max(daysUntil(start, now), 0))}
                        </span>
                      </span>
                      <span className="hidden sm:block">
                        <RegistrationBadge state={event.registration} />
                      </span>
                      <ChevronRight
                        aria-hidden
                        className="size-5 shrink-0 text-muted transition-transform motion-safe:group-hover:translate-x-0.5"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : (
          <Card>
            <h2 className="h-sub mb-3">{t.rolesTitle}</h2>
            <ul className="flex flex-col gap-1">
              {roles.map((grant) => (
                <li key={grant.key}>{t.roles[grant.role]}</li>
              ))}
            </ul>
          </Card>
        )}
        <Card className="flex flex-col gap-5">
          <h2 className="h-sub">{t.dashboard.breakdownTitle}</h2>
          {events.length === 0 ? (
            <p className="text-muted">{t.dashboard.breakdownEmpty}</p>
          ) : (
            <Donut slices={slices} total={events.length} totalLabel={t.dashboard.total} />
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-(--space-stack) md:grid-cols-2">
        {canCreate && (
          <div className="group relative flex items-center justify-between gap-4 overflow-hidden rounded-card bg-navy p-5 text-white shadow-soft-sm transition-shadow has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-gold motion-safe:hover:shadow-soft md:p-6">
            <div>
              <h2 className="h-sub">
                <Link href="/staff/evenements/nouveau" className="after:absolute after:inset-0 after:content-['']">
                  {t.dashboard.createTitle}
                </Link>
              </h2>
              <p className="mt-2 max-w-md text-white/85">{t.dashboard.createHint}</p>
            </div>
            <span
              aria-hidden
              className="grid size-12 shrink-0 place-items-center rounded-full bg-cta text-navy transition-transform motion-safe:group-hover:rotate-90"
            >
              <Plus className="size-6" />
            </span>
          </div>
        )}
        {agenda.length > 0 && (
          <Card className={canCreate ? undefined : "md:col-span-2"}>
            <h2 className="h-sub mb-3">{t.rolesTitle}</h2>
            <ul className="flex flex-col gap-1">
              {roles.map((grant) => (
                <li key={grant.key}>{t.roles[grant.role]}</li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      <SignOutButtons />
    </StaffShell>
  );
}
