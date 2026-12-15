import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { PageShell } from "@/components/app/page-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status-badge";
import { TicketScreen } from "@/features/tickets/ticket-screen";
import { getAuthContext } from "@/server/auth/guards";
import { loadRegistration } from "@/server/registrations/queries";
import { loadTicketOfRegistration } from "@/server/tickets/queries";
import { sec_tickets } from "@/messages/sections/tickets";

const messages = { tickets: sec_tickets } as const;

const t = messages.tickets;

export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/** S09 Mon billet : le QR code à présenter, lisible hors ligne une fois ouvert avec du réseau. */
export default async function TicketPage({ params }: PageProps<"/inscriptions/[id]/billet">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const context = await getAuthContext();
  if (!context) redirect(`/connexion?suite=${encodeURIComponent(`/inscriptions/${id}/billet`)}`);

  // Not found and not yours look the same (T05).
  const file = await loadRegistration(context.supabase, id);
  if (!file) notFound();
  const ticket = await loadTicketOfRegistration(context.supabase, id);
  const shown = ticket && ticket.status !== "pending" ? ticket : null;

  return (
    <PageShell
      title={t.title}
      lead={shown ? t.lead : undefined}
      back={{ href: `/inscriptions/${id}`, label: t.back }}
      badges={<StatusBadge status={file.effectiveStatus} />}
      width="narrow"
    >
      {shown ? (
        <TicketScreen registrationId={id} initial={shown} />
      ) : (
        <Card className="flex flex-col gap-3">
          <h2 className="h-sub">{t.pendingTitle}</h2>
          <p>{t.pendingBy[file.effectiveStatus]}</p>
          <Button asChild variant="secondary" size="sm" className="self-start">
            <Link href={`/inscriptions/${id}`}>{t.openFile}</Link>
          </Button>
        </Card>
      )}
    </PageShell>
  );
}
