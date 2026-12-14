import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { PageShell } from "@/components/app/page-shell";
import { PrintButton } from "@/features/payments/print-button";
import { ReceiptSheet } from "@/features/payments/receipt-sheet";
import { publicEnv } from "@/lib/env";
import { getAuthContext } from "@/server/auth/guards";
import { messages } from "@/messages/fr";

const t = messages.payments.receipt;

export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/** The receipt of a paid file, for its owner: the same sheet as at the desk, ready to print or save as PDF. */
export default async function ReceiptPage({ params }: PageProps<"/inscriptions/[id]/recu">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const context = await getAuthContext();
  if (!context) redirect(`/connexion?suite=${encodeURIComponent(`/inscriptions/${id}/recu`)}`);

  // Row security gives the owner their own payments only: somebody else's file is simply not found (T05).
  const { data: payment } = await context.supabase
    .from("payments")
    .select("id")
    .eq("registration_id", id)
    .eq("status", "confirmed")
    .eq("applied", true)
    .order("confirmed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!payment) notFound();
  const { data: rows } = await context.supabase.rpc("receipt_for_print", { p_payment_id: payment.id });
  const receipt = rows?.[0];
  if (!receipt) notFound();

  const { data: coded } = await context.supabase
    .from("receipts")
    .select("verification_code")
    .eq("payment_id", payment.id)
    .maybeSingle();
  const verifyUrl = coded ? `${publicEnv().NEXT_PUBLIC_APP_URL}/verifier-recu/${coded.verification_code}` : undefined;

  return (
    <PageShell title={t.title} back={{ href: `/inscriptions/${id}`, label: t.back }} width="narrow">
      <div className="flex flex-col gap-4">
        <ReceiptSheet receipt={receipt} verifyUrl={verifyUrl} />
        <PrintButton />
      </div>
    </PageShell>
  );
}
