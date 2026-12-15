"use client";

import { useEffect, useState } from "react";
import { prepareOffline } from "@/features/tickets/offline";
import { sec_payments } from "@/messages/sections/payments";
import { keepReceipt, keptReceipt } from "./receipt-store";
import { VerifiableReceipt, type ReceiptPrint } from "./verifiable-receipt";

const messages = { payments: sec_payments } as const;

/** Online: keeps the receipt on the phone and readies the offline page, silently. */
export function KeepReceiptOffline({ receipt }: { receipt: ReceiptPrint }) {
  useEffect(() => {
    keepReceipt(receipt);
    void prepareOffline();
  }, [receipt]);
  return null;
}

/** The offline page: the receipt this phone kept, or a plain sentence. Nothing is read from the server. */
export function OfflineReceipt() {
  const [state, setState] = useState<{ receipt: ReceiptPrint | null } | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    const timer = setTimeout(() => setState({ receipt: keptReceipt(id) }), 0);
    return () => clearTimeout(timer);
  }, []);
  if (!state) return null;
  if (!state.receipt) return <p>{messages.payments.receipt.offlineMissing}</p>;
  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="text-sm text-muted print:hidden">
        {messages.payments.receipt.offline}
      </p>
      <VerifiableReceipt receipt={state.receipt} />
    </div>
  );
}
