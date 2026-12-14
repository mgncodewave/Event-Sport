import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/app/staff-shell";
import { Card } from "@/components/ui/layout";
import { MethodsForm, type MethodRow } from "@/features/manual-payments/methods-form";
import { ReviewQueue, type QueueRow } from "@/features/manual-payments/review-queue";
import { guardStaffPage } from "@/server/events/page-guard";
import { loadEventName } from "@/server/payments/event-name";

export const metadata: Metadata = { title: "Paiements manuels", robots: { index: false } };
export const instant = false;

/** Airtel / Moov payments made by hand: the numbers to pay to, and the declared payments to check (E2). */
export default async function ManualPaymentsPage({ params }: PageProps<"/staff/evenements/[id]/paiements-manuels">) {
  const { id } = await params;
  const context = await guardStaffPage(["finance", "event_manager"], { eventId: id });
  const event = await loadEventName(context.supabase, id);
  if (!event) notFound();

  const [{ data: queue }, { data: methods }] = await Promise.all([
    context.supabase.rpc("manual_payments_queue", { p_event_id: id }),
    context.supabase
      .from("payment_methods")
      .select("operator, receiver_number, holder_name, instructions, active")
      .eq("event_id", id),
  ]);
  const rows: QueueRow[] = (queue ?? []).map((q) => ({
    paymentId: q.payment_id,
    person: q.person,
    operator: q.operator,
    amountFcfa: q.amount_fcfa,
    transactionId: q.transaction_id,
    payerMasked: q.payer_masked,
    state: q.state,
    declaredAt: q.declared_at,
    hasProof: q.has_proof,
    reviewNote: q.review_note,
    own: q.own,
  }));
  const byOperator = new Map((methods ?? []).map((m) => [m.operator, m]));
  const methodRows: MethodRow[] = (["airtel", "moov"] as const).map((operator) => ({
    operator,
    receiverNumber: byOperator.get(operator)?.receiver_number ?? "",
    holderName: byOperator.get(operator)?.holder_name ?? "",
    instructions: byOperator.get(operator)?.instructions ?? "",
    active: byOperator.get(operator)?.active ?? false,
  }));

  return (
    <StaffShell
      title={`Paiements manuels · ${event.name}`}
      lead="Les participants paient depuis leur téléphone vers ton numéro, puis déclarent le paiement. Vérifie-le ici."
      back={{ href: `/staff/evenements/${id}`, label: "Retour à l'événement" }}
    >
      <Card className="flex flex-col gap-4">
        <h2 className="h-sub">À vérifier</h2>
        <ReviewQueue rows={rows} />
      </Card>
      <Card className="flex flex-col gap-4">
        <h2 className="h-sub">Numéros de paiement</h2>
        <MethodsForm eventId={id} rows={methodRows} />
      </Card>
    </StaffShell>
  );
}
