import type { Metadata } from "next";
import { PageShell } from "@/components/app/page-shell";
import { PrintButton } from "@/features/payments/print-button";
import { OfflineReceipt } from "@/features/payments/receipt-offline";
import { sec_payments } from "@/messages/sections/payments";

const messages = { payments: sec_payments } as const;

const t = messages.payments.receipt;

export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/**
 * The page the phone falls back to when a receipt cannot be loaded (no network). It holds nothing personal: the
 * receipt is drawn in the browser from what this phone kept when it was opened online. Nothing here reads the session.
 */
export default function OfflineReceiptPage() {
  return (
    <PageShell title={t.title} width="narrow" bell={false}>
      <div className="flex flex-col gap-4">
        <OfflineReceipt />
        <PrintButton />
      </div>
    </PageShell>
  );
}
