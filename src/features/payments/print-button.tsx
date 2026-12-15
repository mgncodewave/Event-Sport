"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sec_payments } from "@/messages/sections/payments";

const messages = { payments: sec_payments } as const;

/** Opens the browser's print dialog (also "save as PDF" on a phone). Hidden on paper. */
export function PrintButton() {
  return (
    <Button variant="secondary" size="sm" className="self-start print:hidden" onClick={() => window.print()}>
      <Printer aria-hidden className="size-4" />
      {messages.payments.receipt.print}
    </Button>
  );
}
