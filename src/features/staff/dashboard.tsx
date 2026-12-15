import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Circle,
  DoorOpen,
  Layers,
  PencilLine,
  Plus,
  Trophy,
  Users,
  Wallet,
  Armchair,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { Donut } from "@/components/ui/donut";
import { Card } from "@/components/ui/layout";
import { AreaChart } from "@/components/ui/area-chart";
import { StatTile } from "@/components/ui/stat-tile";
import { EventStatusBadge, RegistrationBadge } from "@/features/events/event-badges";
import { SignOutButtons } from "@/features/auth/profile-forms";
import { dayAndMonth, daysUntil, formatDay, formatTime } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import { publishBlockers } from "@/features/events/status";
import type { EventPulse } from "@/server/dashboard/pulse";
import type { EventDetail } from "@/server/events/queries";
import type { AppRole } from "@/lib/session-policy";
import type { EventListItem } from "@/server/events/queries";
import { sec_staff } from "@/messages/sections/staff";
import { sec_events } from "@/messages/sections/events";

const messages = { staff: sec_staff, events: sec_events } as const;

const t = messages.staff;

const statusColor = {
  public: "var(--color-green)",
  draft: "var(--color-coral)",
  private: "var(--color-forest)",
  closed: "var(--color-ink)",
  cancelled: "var(--color-danger)",
} as const;

/** Staff console home: next event, split by status, key figures, shortcuts. Pure display, data comes from the page. */
export interface DashboardFocus {
  detail: EventDetail;
  pulse: EventPulse | null;
  collected: number | null;
}

export function StaffDashboard({
  events,
  roles,
  canCreate,
  now,
  focus = null,
}: {
  events: EventListItem[];
  roles: { key: string; role: AppRole }[];
  canCreate: boolean;
  now: Date;
  /** The next event, with its registrations (and money for Finance), when the caller may read them. */
  focus?: DashboardFocus | null;
}) {
  const upcoming = events
    .filter((e) => e.firstStart && new Date(e.firstStart) >= now && e.status !== "cancelled" && e.status !== "closed")
    .sort((a, b) => (a.firstStart ?? "").localeCompare(b.firstStart ?? ""));
  const next = upcoming[0] ?? null;
  const nextStart = next?.firstStart ? new Date(next.firstStart) : null;
  const nextStub = nextStart ? dayAndMonth(nextStart) : null;

  const agenda = upcoming.slice(1, 5);
  const kpis: { key: keyof typeof t.dashboard.kpi; value: number; icon: LucideIcon; color: string }[] = [
    { key: "events", value: events.length, icon: Layers, color: "var(--color-lime)" },
    {
      key: "open",
      value: events.filter((e) => e.registration === "open").length,
      icon: DoorOpen,
      color: "var(--color-green)",
    },
    { key: "upcoming", value: upcoming.length, icon: CalendarDays, color: "var(--color-coral)" },
    {
      key: "drafts",
      value: events.filter((e) => e.status === "draft").length,
      icon: PencilLine,
      color: "var(--color-warning)",
    },
  ];

  const slices = (["public", "draft", "private", "closed", "cancelled"] as const).map((status) => ({
    label: messages.events.status[status],
    value: events.filter((e) => e.status === status).length,
    color: statusColor[status],
  }));

  return (
    <StaffShell title={t.homeTitle} lead={t.homeLead}>
      <section
        aria-labelledby="next-event"
        className="@container relative isolate overflow-hidden rounded-[1.75rem] border border-white/10 bg-[radial-gradient(120%_140%_at_85%_10%,rgb(184_242_59/0.22),transparent_55%),radial-gradient(90%_120%_at_10%_100%,rgb(255_112_77/0.18),transparent_60%),linear-gradient(135deg,#13241f,#0b1714_60%,#050d0b)] p-5 text-white shadow-lift sm:p-7 lg:p-9"
      >
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute inset-0 opacity-40 [background:repeating-linear-gradient(115deg,transparent_0_46px,rgb(255_255_255/0.05)_46px_48px)]" />
          <Trophy className="absolute -right-8 -bottom-10 size-52 rotate-[-12deg] text-lime/[0.06] @3xl:right-[38%] @3xl:size-64" />
        </div>
        <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-white/90">
          <CalendarClock aria-hidden className="size-4 text-lime" />
          {t.dashboard.nextTitle}
        </p>
        {next && nextStart && nextStub ? (
          <div className="flex flex-col gap-6 @3xl:flex-row @3xl:items-end @3xl:justify-between @3xl:gap-10">
            <div className="min-w-0">
              <h2
                id="next-event"
                className="font-display text-[clamp(1.8rem,1.1rem+3vw,3.4rem)] leading-[1.02] font-bold tracking-[-0.02em] break-words uppercase"
              >
                {next.name}
              </h2>
              <p className="mt-2 text-white/90 first-letter:uppercase">{formatDay(nextStart)}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <EventStatusBadge status={next.status} />
                <RegistrationBadge state={next.registration} />
              </div>
            </div>
            <div className="flex flex-col gap-4 @3xl:items-end">
              <div className="flex items-baseline gap-3">
                <span aria-hidden className="num-display text-6xl text-lime @3xl:text-7xl">
                  {nextStub.day}
                </span>
                <span className="text-lg font-bold text-coral uppercase">
                  {t.dashboard.daysLeft(Math.max(daysUntil(nextStart, now), 0))}
                </span>
              </div>
              <Button asChild size="lg" className="self-start @3xl:self-end">
                <Link href={`/staff/evenements/${next.id}`}>{t.dashboard.open}</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <h2 id="next-event" className="h-section">
              {t.dashboard.nextNone}
            </h2>
            <p className="max-w-md text-white/90">{t.dashboard.nextNoneHint}</p>
            {canCreate && (
              <Button asChild size="lg" className="self-start">
                <Link href="/staff/evenements/nouveau">{messages.events.list.create}</Link>
              </Button>
            )}
          </div>
        )}
      </section>

      {focus && <EventFocus focus={focus} />}

      <section aria-labelledby="org-title" className="@container flex flex-col gap-3">
        <h2 id="org-title" className="h-sub">
          {t.dashboard.orgTitle}
        </h2>
        <ul
          aria-label={t.dashboard.kpiLabel}
          className="grid grid-cols-2 gap-3 sm:gap-(--space-stack) @3xl:grid-cols-4"
        >
          {kpis.map(({ key, value, icon, color }) => (
            <StatTile key={key} label={t.dashboard.kpi[key]} value={value} icon={icon} color={color} />
          ))}
        </ul>
      </section>

      <div className="@container">
        <div className="grid grid-cols-1 gap-(--space-stack) @4xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          {agenda.length > 0 ? (
            <Card className="@container flex flex-col gap-2">
              <h2 className="h-sub mb-1">{t.dashboard.agendaTitle}</h2>
              <ul className="-mx-2 flex flex-col divide-y divide-line">
                {agenda.map((event) => {
                  const start = new Date(event.firstStart as string);
                  const stub = dayAndMonth(start);
                  return (
                    <li key={event.id}>
                      <Link
                        href={`/staff/evenements/${event.id}`}
                        className="group flex min-h-16 items-center gap-4 rounded-field px-2 py-3 transition-colors hover:bg-white/5"
                      >
                        <span
                          aria-hidden
                          className="flex w-14 shrink-0 flex-col items-center rounded-xl border border-white/10 bg-night py-2 text-white"
                        >
                          <span className="num-display text-3xl">{stub.day}</span>
                          <span className="text-sm font-bold tracking-wide text-coral uppercase">{stub.month}</span>
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="font-bold text-ink">{event.name}</span>
                          <span className="text-sm text-muted">
                            {t.dashboard.daysLeft(Math.max(daysUntil(start, now), 0))}
                          </span>
                        </span>
                        <span className="hidden @md:block">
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
      </div>

      <div className="@container">
        <div className="grid grid-cols-1 gap-(--space-stack) @2xl:grid-cols-2">
          {canCreate && (
            <div className="group relative flex items-center justify-between gap-4 overflow-hidden rounded-card border border-lime/30 bg-[linear-gradient(135deg,rgb(184_242_59/0.16),rgb(184_242_59/0.03))] p-5 text-ink shadow-soft-sm transition-shadow has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-coral motion-safe:hover:shadow-soft md:p-6">
              <div>
                <h2 className="h-sub">
                  <Link href="/staff/evenements/nouveau" className="after:absolute after:inset-0 after:content-['']">
                    {t.dashboard.createTitle}
                  </Link>
                </h2>
                <p className="mt-2 max-w-md text-muted">{t.dashboard.createHint}</p>
              </div>
              <span
                aria-hidden
                className="grid size-12 shrink-0 place-items-center rounded-full bg-lime text-night transition-transform motion-safe:group-hover:rotate-90"
              >
                <Plus className="size-6" />
              </span>
            </div>
          )}
          {agenda.length > 0 && (
            <Card className={canCreate ? undefined : "@2xl:col-span-2"}>
              <h2 className="h-sub mb-3">{t.rolesTitle}</h2>
              <ul className="flex flex-col gap-1">
                {roles.map((grant) => (
                  <li key={grant.key}>{t.roles[grant.role]}</li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
      <SignOutButtons />
    </StaffShell>
  );
}

const pulseColors = {
  registered: "var(--color-lime)",
  places: "var(--color-green)",
  collected: "var(--color-coral)",
  alerts: "var(--color-warning)",
} as const;

/** The next event in detail (brand board): four key figures, the registration curve, the planning and the checklist. */
function EventFocus({ focus }: { focus: DashboardFocus }) {
  const { detail, pulse, collected } = focus;
  const d = t.dashboard;
  const quota = detail.categories.reduce((sum, c) => sum + c.quota, 0);
  const series = pulse?.series ?? [];
  const blockers = new Set(detail.blockers);
  const checks = publishBlockers.map((key) => ({ key, done: !blockers.has(key) }));
  const percent = Math.round((checks.filter((c) => c.done).length / checks.length) * 100);
  const sessions = [...detail.sessions].sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 6);

  return (
    <>
      {pulse ? (
        <div className="@container">
          <ul
            aria-label={d.pulse.label}
            className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-(--space-stack) @3xl:grid-cols-4"
          >
            <StatTile label={d.pulse.registered} value={pulse.registered} icon={Users} color={pulseColors.registered} />
            <StatTile
              label={d.pulse.places}
              value={Math.max(quota - pulse.registered, 0)}
              icon={Armchair}
              color={pulseColors.places}
              hint={d.pulse.placesOf(quota)}
            />
            <StatTile
              label={d.pulse.collected}
              value={collected === null ? "—" : formatFcfa(collected)}
              icon={Wallet}
              color={pulseColors.collected}
              hint={collected === null ? d.pulse.collectedHidden : undefined}
              compact
            />
            <StatTile
              label={d.pulse.alerts}
              value={pulse.documentsReview + pulse.reservedCash}
              icon={AlertTriangle}
              color={pulseColors.alerts}
              hint={d.pulse.alertsDetail(pulse.documentsReview, pulse.reservedCash)}
            />
          </ul>
        </div>
      ) : (
        <p className="text-muted">{d.pulse.unavailable}</p>
      )}

      <div className="@container">
        <div className="grid grid-cols-1 gap-(--space-stack) @2xl:grid-cols-2 @6xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)]">
          {pulse && (
            <Card className="flex flex-col gap-3">
              <div>
                <h2 className="h-sub">{d.chart.title}</h2>
                <p className="text-sm text-muted">{d.chart.lead}</p>
              </div>
              <AreaChart
                className="mt-4 text-ink"
                points={series.map((p) => p.total)}
                labels={[d.chart.start, d.chart.middle, d.chart.today]}
                lastLabel={d.chart.last(pulse.registered)}
                summary={d.chart.summary(series[0]?.total ?? 0, pulse.registered)}
              />
            </Card>
          )}
          <Card className="flex flex-col gap-3">
            <h2 className="h-sub">{d.planning.title}</h2>
            {sessions.length === 0 ? (
              <p className="text-muted">{d.planning.empty}</p>
            ) : (
              <ol className="relative flex flex-col gap-4 before:absolute before:top-2 before:bottom-2 before:left-[4.6rem] before:w-px before:bg-line">
                {sessions.map((session, i) => {
                  const start = new Date(session.starts_at);
                  return (
                    <li key={session.id} className="relative flex items-start gap-4">
                      <span className="w-14 shrink-0 text-right text-sm font-bold text-ink tabular-nums">
                        {formatTime(start)}
                      </span>
                      <span
                        aria-hidden
                        className="relative z-10 mt-1 size-3 shrink-0 rounded-full ring-4 ring-surface"
                        style={{ background: i % 2 === 0 ? "var(--color-coral)" : "var(--color-lime)" }}
                      />
                      <span className="min-w-0">
                        <span className="block font-semibold">{session.name}</span>
                        <span className="block text-sm text-muted first-letter:uppercase">{formatDay(start)}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
          <Card className="flex flex-col gap-3 @2xl:col-span-2 @6xl:col-span-1">
            <h2 className="h-sub">{d.checklist.title}</h2>
            <ul className="flex flex-col gap-2.5">
              {checks.map(({ key, done }) => (
                <li key={key} className="flex items-start gap-3">
                  {done ? (
                    <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-green" />
                  ) : (
                    <Circle aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
                  )}
                  <span className={done ? "" : "font-semibold"}>
                    {d.checklist.items[key]}
                    <span className="sr-only"> : {done ? d.checklist.done : d.checklist.todo}</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-2">
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-label={d.checklist.title}
                className="h-2.5 overflow-hidden rounded-full bg-neutral-bg"
              >
                <div
                  className="h-full rounded-full bg-lime transition-[width] duration-700"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <p className="mt-2 text-right text-sm font-bold tabular-nums">{d.checklist.progress(percent)}</p>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
