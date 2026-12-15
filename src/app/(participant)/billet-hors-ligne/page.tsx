import type { Metadata } from "next";
import { PageShell } from "@/components/app/page-shell";
import { OfflineTicket } from "@/features/tickets/offline-ticket";
import { sec_tickets } from "@/messages/sections/tickets";

const messages = { tickets: sec_tickets } as const;

const t = messages.tickets;

export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/**
 * The page the phone falls back to when the ticket page cannot be loaded (no network). It holds nothing personal:
 * the ticket is drawn in the browser from what this phone stored (D-099). Nothing here reads the session.
 */
export default function OfflineTicketPage() {
  return (
    <PageShell title={t.title} width="narrow" bell={false}>
      <OfflineTicket />
    </PageShell>
  );
}
