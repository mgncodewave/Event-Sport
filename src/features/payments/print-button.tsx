"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/fr";

/** Opens the browser's print dialog (also "save as PDF" on a phone). Hidden on paper. */
export function PrintButton() {
  return (
    <Button variant="secondary" size="sm" className="self-start print:hidden" onClick={() => window.print()}>
      <Printer aria-hidden className="size-4" />
      {messages.payments.receipt.print}
    </Button>
  );
}
