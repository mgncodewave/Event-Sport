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
import { messages } from "@/messages/fr";

const t = messages.registration.list;

export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/** S10 (début) Mes inscriptions : celles du compte et celles des enfants, en cours d’abord. */
export default async function MyRegistrationsPage() {
  const context = await getAuthContext();
  if (!context) redirect("/connexion?suite=/inscriptions");
  const files = await loadMyRegistrations(context.supabase);
  const active = files.filter((f) => isActive(f.status));
  const past = files.filter((f) => !isActive(f.status));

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
          <Section title={t.active} files={active} />
          <Section title={t.past} files={past} />
        </div>
      )}
    </PageShell>
  );
}

function Section({ title, files }: { title: string; files: RegistrationFile[] }) {
  if (files.length === 0) return null;
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h2 className="h-sub">{title}</h2>
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {files.map((file) => (
          <li key={file.id}>
            <FileCard file={file} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function FileCard({ file }: { file: RegistrationFile }) {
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
      <Button asChild variant="secondary" size="sm" className="mt-auto self-start">
        {/* The visible words stay first in the accessible name; the rest tells apart the cards read one after another. */}
        <Link href={`/inscriptions/${file.id}`} aria-label={`${action}, ${who}, ${file.event.name}`}>
          {action}
        </Link>
      </Button>
    </Card>
  );
}
