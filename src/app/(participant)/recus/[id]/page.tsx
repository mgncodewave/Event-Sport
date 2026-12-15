import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { PageShell } from "@/components/app/page-shell";
import { VoidReceiptDialog } from "@/features/payments/manual-forms";
import { PrintButton } from "@/features/payments/print-button";
import { KeepReceiptOffline } from "@/features/payments/receipt-offline";
import { VerifiableReceipt, receiptFromRow } from "@/features/payments/verifiable-receipt";
import { publicEnv } from "@/lib/env";
import { getAuthContext } from "@/server/auth/guards";
import { sec_payments } from "@/messages/sections/payments";

const messages = { payments: sec_payments } as const;

const t = messages.payments.receipt;

export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/**
 * A receipt (E2): for the owner of the file and the event's finance only (row security; not found and not yours look
 * the same). Printable on A4, savable as PDF, and shown again without network once opened on this phone.
 */
export default async function ReceiptPage({ params }: PageProps<"/recus/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const context = await getAuthContext();
  if (!context) redirect(`/connexion?suite=${encodeURIComponent(`/recus/${id}`)}`);

  const { data: row } = await context.supabase
    .from("receipts")
    .select(
      "id, number, amount_fcfa, issued_at, verification_code, status, voided_at, void_reason, snapshot, event_id, registration_id",
    )
    .eq("id", id)
    .maybeSingle();
  if (!row) notFound();
  const verifyUrl = new URL(`/verifier-recu/${row.verification_code}`, publicEnv().NEXT_PUBLIC_APP_URL).toString();
  const receipt = receiptFromRow(row, verifyUrl);
  const canVoid =
    row.status === "issued" &&
    context.roles.some(
      (grant) =>
        (grant.role === "finance" && (grant.eventId === null || grant.eventId === row.event_id)) ||
        grant.role === "platform_admin",
    );
  const isOwnerView = !context.roles.some((grant) => grant.role === "finance" || grant.role === "platform_admin");

  return (
    <PageShell title={t.title} back={{ href: `/inscriptions/${row.registration_id}`, label: t.back }} width="narrow">
      <div className="flex flex-col gap-4">
        <VerifiableReceipt receipt={receipt} />
        <div className="flex flex-wrap gap-3 print:hidden">
          <PrintButton />
          {canVoid && <VoidReceiptDialog eventId={row.event_id} receiptId={row.id} label={t.number(row.number)} />}
        </div>
        {isOwnerView && <KeepReceiptOffline receipt={receipt} />}
      </div>
    </PageShell>
  );
}
