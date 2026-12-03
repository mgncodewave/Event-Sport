import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { PageShell } from "@/components/app/page-shell";
import { StatusBadge } from "@/components/ui/status-badge";
import { FileBody, Recap } from "@/features/registrations/file-view";
import { getAuthContext } from "@/server/auth/guards";
import { loadHealthNote, loadRegistration } from "@/server/registrations/queries";
import { messages } from "@/messages/fr";

const t = messages.registration;

export const metadata: Metadata = { title: t.file.recap, robots: { index: false } };
export const instant = false;

/** S06 Inscription (suite) : formulaire tant qu’aucune place n’est tenue, puis la réservation, puis le dossier. */
export default async function RegistrationPage({ params }: PageProps<"/inscriptions/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound(); // never looked up: no query for junk input
  const context = await getAuthContext();
  if (!context) redirect(`/connexion?suite=${encodeURIComponent(`/inscriptions/${id}`)}`);

  // Not found and not yours look the same (T05): the database only returns what this account manages.
  const file = await loadRegistration(context.supabase, id);
  if (!file) notFound();

  const [rulesResult, eventResult, health] = await Promise.all([
    context.supabase
      .from("event_rules")
      .select("version, body, created_at")
      .eq("event_id", file.event.id)
      .eq("is_active", true)
      .maybeSingle(),
    context.supabase.from("events").select("cash_hold_hours").eq("id", file.event.id).maybeSingle(),
    file.hasHealthInfo ? loadHealthNote(context.supabase, file.id) : Promise.resolve(""),
  ]);
  const rules = rulesResult.data
    ? { version: rulesResult.data.version, body: rulesResult.data.body, createdAt: rulesResult.data.created_at }
    : null;
  const now = new Date();

  return (
    <PageShell
      title={file.event.name}
      lead={`${file.participant.firstName} ${file.participant.lastName}`}
      back={{ href: "/inscriptions", label: t.file.back }}
      badges={<StatusBadge status={file.effectiveStatus} />}
      width="page"
    >
      <div className="grid grid-cols-1 gap-(--space-stack) lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-10">
        <div className="order-2 min-w-0 lg:order-1">
          <FileBody data={{ file, rules, health, cashHoldHours: eventResult.data?.cash_hold_hours ?? 48, now }} />
        </div>
        <div className="order-1 lg:order-2">
          <Recap file={file} />
        </div>
      </div>
    </PageShell>
  );
}
