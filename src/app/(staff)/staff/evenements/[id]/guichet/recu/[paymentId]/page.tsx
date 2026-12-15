import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { StaffShell } from "@/components/app/staff-shell";
import { PrintButton } from "@/features/payments/print-button";
import { ReceiptSheet } from "@/features/payments/receipt-sheet";
import { guardStaffPage } from "@/server/events/page-guard";
import { sec_payments } from "@/messages/sections/payments";

const messages = { payments: sec_payments } as const;

const t = messages.payments.desk;
export const metadata: Metadata = { title: t.receiptTitle, robots: { index: false } };
export const instant = false;

const DESK_ROLES = ["door_agent", "finance", "event_manager"] as const;

/** The receipt to hand over: the same sheet as the participant's, ready to print. Only whoever collected it, Finance and the manager read it. */
export default async function DeskReceiptPage({
  params,
}: PageProps<"/staff/evenements/[id]/guichet/recu/[paymentId]">) {
  const { id, paymentId } = await params;
  if (!z.uuid().safeParse(paymentId).success) notFound();
  const context = await guardStaffPage(DESK_ROLES, { eventId: id });
  const { data: rows } = await context.supabase.rpc("receipt_for_print", { p_payment_id: paymentId });
  const receipt = rows?.[0];
  if (!receipt) notFound();

  return (
    <StaffShell title={t.receiptTitle} back={{ href: `/staff/evenements/${id}/guichet`, label: t.receiptBack }}>
      <div className="flex flex-col gap-4">
        <ReceiptSheet receipt={receipt} />
        <PrintButton />
      </div>
    </StaffShell>
  );
}
