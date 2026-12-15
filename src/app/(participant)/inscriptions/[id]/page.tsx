import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { PageShell } from "@/components/app/page-shell";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { DocumentsCard } from "@/features/documents/documents-card";
import { FileBody, Recap } from "@/features/registrations/file-view";
import { getAuthContext } from "@/server/auth/guards";
import { loadDocumentSlots } from "@/server/documents/queries";
import { serverEnv } from "@/lib/env";
import { loadManualPayment, loadManualReceived, loadPaymentMethods } from "@/server/payments/manual";
import { loadCurrentPayment, loadReceiptNumber } from "@/server/payments/queries";
import { loadHealthNote, loadRegistration } from "@/server/registrations/queries";
import { sec_registration } from "@/messages/sections/registration";

const messages = { registration: sec_registration } as const;

const t = messages.registration;

export const metadata: Metadata = { title: t.file.recap, robots: { index: false } };
export const instant = false;

/** From the moment a place is held; the same list as the deposit page. */
const DOCUMENT_STATES = [
  "pending_payment",
  "reserved_cash",
  "paid",
  "documents_review",
  "rejected",
  "validated",
] as const;

/** The files that were paid: the receipt is one tap away from them. */
const RECEIPT_STATES = ["paid", "documents_review", "rejected", "validated", "present"] as const;

/** S06 Inscription (suite) : formulaire tant qu’aucune place n’est tenue, puis la réservation, puis le dossier. */
export default async function RegistrationPage({ params }: PageProps<"/inscriptions/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound(); // never looked up: no query for junk input
  const context = await getAuthContext();
  if (!context) redirect(`/connexion?suite=${encodeURIComponent(`/inscriptions/${id}`)}`);

  // Not found and not yours look the same (T05): the database only returns what this account manages.
  const file = await loadRegistration(context.supabase, id);
  if (!file) notFound();

  const [rulesResult, eventResult, health, payment, receiptNumber] = await Promise.all([
    context.supabase
      .from("event_rules")
      .select("version, body, created_at")
      .eq("event_id", file.event.id)
      .eq("is_active", true)
      .maybeSingle(),
    context.supabase.from("events").select("cash_hold_hours").eq("id", file.event.id).maybeSingle(),
    file.hasHealthInfo ? loadHealthNote(context.supabase, file.id) : Promise.resolve(""),
    file.effectiveStatus === "pending_payment" ? loadCurrentPayment(context.supabase, file.id) : Promise.resolve(null),
    (RECEIPT_STATES as readonly string[]).includes(file.effectiveStatus)
      ? loadReceiptNumber(context.supabase, file.id)
      : Promise.resolve(null),
  ]);
  const pendingPayment = file.effectiveStatus === "pending_payment";
  const methods =
    pendingPayment && file.amountFcfa > 0 ? await loadPaymentMethods(context.supabase, file.event.id) : [];
  const manual =
    methods.length > 0
      ? {
          methods,
          payment: await loadManualPayment(context.supabase, file.id, file.reservedUntil),
          receivedFcfa: await loadManualReceived(context.supabase, file.id),
        }
      : undefined;
  const env = serverEnv();
  const sandbox = env.APP_ENV !== "production" && env.PAYMENT_PROVIDER === "mock";
  const rules = rulesResult.data
    ? { version: rulesResult.data.version, body: rulesResult.data.body, createdAt: rulesResult.data.created_at }
    : null;
  const now = new Date();
  const documentsOpen = (DOCUMENT_STATES as readonly string[]).includes(file.effectiveStatus);
  const slots = documentsOpen ? await loadDocumentSlots(context.supabase, file.id) : [];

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
          <div className="flex flex-col gap-(--space-stack)">
            <FileBody
              data={{
                file,
                rules,
                health,
                cashHoldHours: eventResult.data?.cash_hold_hours ?? 48,
                now,
                payment,
                sandbox,
                receiptNumber,
                manual,
              }}
            />
            {file.effectiveStatus === "validated" && (
              <Button asChild size="lg" className="self-start">
                <Link href={`/inscriptions/${file.id}/billet`}>{messages.registration.list.ticket}</Link>
              </Button>
            )}
            {documentsOpen && (
              <DocumentsCard
                registrationId={file.id}
                slots={slots}
                beforePayment={file.effectiveStatus === "pending_payment" || file.effectiveStatus === "reserved_cash"}
              />
            )}
          </div>
        </div>
        <div className="order-1 lg:order-2">
          <Recap file={file} />
        </div>
      </div>
    </PageShell>
  );
}
