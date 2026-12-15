import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status-badge";
import { isActive, referenceOf } from "@/features/registrations/status";
import type { RegistrationFile } from "@/features/registrations/types";
import { formatDayTime } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import { getAuthContext } from "@/server/auth/guards";
import { loadMyRegistrations } from "@/server/registrations/queries";
import { sec_registration } from "@/messages/sections/registration";

const messages = { registration: sec_registration } as const;

const t = messages.registration.list;

export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/** S10 (début) Mes inscriptions : celles du compte et celles des enfants, en cours d’abord. */
export default async function MyRegistrationsPage({ searchParams }: PageProps<"/inscriptions">) {
  const context = await getAuthContext();
  if (!context) redirect("/connexion?suite=/inscriptions");
  const all = await loadMyRegistrations(context.supabase);
  // One tab per person of the account when there are several (the parent and each child).
  const people = [...new Map(all.map((f) => [f.participant.id, f.participant])).values()];
  const wanted = (await searchParams).pour;
  const only = typeof wanted === "string" && people.some((p) => p.id === wanted) ? wanted : null;
  const files = only ? all.filter((f) => f.participant.id === only) : all;
  const active = files.filter((f) => isActive(f.status));
  const past = files.filter((f) => !isActive(f.status));
  const { data: ticketRows } = await context.supabase.from("tickets").select("registration_id").eq("status", "active");
  const withTicket = new Set((ticketRows ?? []).map((row) => row.registration_id));

  return (
    <PageShell title={t.title} lead={t.lead} width="page">
      {files.length === 0 ? (
        <EmptyState
          title={t.empty}
          action={
            <Button asChild>
              <Link href="/evenements">{t.emptyAction}</Link>
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-(--space-stack)">
          {people.length > 1 && <PeopleTabs people={people} current={only} />}
          <Section title={t.active} files={active} withTicket={withTicket} />
          <Section title={t.past} files={past} withTicket={withTicket} />
        </div>
      )}
    </PageShell>
  );
}

function PeopleTabs({ people, current }: { people: RegistrationFile["participant"][]; current: string | null }) {
  const items = [{ id: null, label: t.everyone }, ...people.map((p) => ({ id: p.id, label: p.firstName }))];
  return (
    <nav aria-label={t.filterLabel}>
      <ul className="flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item.id ?? "all"}>
            <Link
              href={item.id ? `/inscriptions?pour=${item.id}` : "/inscriptions"}
              aria-current={item.id === current ? "page" : undefined}
              className="inline-flex min-h-11 items-center rounded-full border-2 border-ink px-4 text-sm font-bold aria-[current=page]:bg-ink aria-[current=page]:text-paper"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Section({
  title,
  files,
  withTicket,
}: {
  title: string;
  files: RegistrationFile[];
  withTicket: ReadonlySet<string>;
}) {
  if (files.length === 0) return null;
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h2 className="h-sub">{title}</h2>
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {files.map((file) => (
          <li key={file.id}>
            <FileCard file={file} hasTicket={withTicket.has(file.id)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function FileCard({ file, hasTicket }: { file: RegistrationFile; hasTicket: boolean }) {
  const who = `${file.participant.firstName} ${file.participant.lastName}`;
  const first = file.event.firstSessionAt ? formatDayTime(new Date(file.event.firstSessionAt)) : null;
  const action =
    file.effectiveStatus === "expired" || file.effectiveStatus === "draft"
      ? messages.registration.start.resume
      : t.open;
  return (
    <Card className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-lg font-bold break-words">{file.event.name}</h3>
        <StatusBadge status={file.effectiveStatus} />
      </div>
      <p className="text-sm text-muted">
        {file.participant.isMinor ? t.forChild(who) : t.for(who)} · {file.category.label}
      </p>
      <p className="text-sm text-muted">
        {first && <>{first} · </>}
        {file.amountFcfa === 0 ? messages.registration.start.free : formatFcfa(file.amountFcfa)} ·{" "}
        {referenceOf(file.id)}
      </p>
      {t.next[file.effectiveStatus] && <p className="text-sm font-medium">{t.next[file.effectiveStatus]}</p>}
      <div className="mt-auto flex flex-wrap gap-2">
        {(["paid", "documents_review", "rejected", "validated", "present"] as const).includes(
          file.effectiveStatus as "paid",
        ) &&
          file.amountFcfa > 0 && (
            <Button asChild variant="ghost" size="sm">
              <Link href={`/inscriptions/${file.id}/recu`} aria-label={`${t.receipt}, ${who}, ${file.event.name}`}>
                {t.receipt}
              </Link>
            </Button>
          )}
        {hasTicket && (
          <Button asChild size="sm">
            <Link href={`/inscriptions/${file.id}/billet`} aria-label={`${t.ticket}, ${who}, ${file.event.name}`}>
              {t.ticket}
            </Link>
          </Button>
        )}
        <Button asChild variant="secondary" size="sm">
          {/* The visible words stay first in the accessible name; the rest tells apart the cards read one after another. */}
          <Link href={`/inscriptions/${file.id}`} aria-label={`${action}, ${who}, ${file.event.name}`}>
            {action}
          </Link>
        </Button>
      </div>
    </Card>
  );
}
