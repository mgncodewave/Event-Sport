"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { messages } from "@/messages/fr";
import { prepareOffline } from "./offline";
import { TicketScreen } from "./ticket-screen";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Inner() {
  const id = useSearchParams().get("id") ?? "";
  if (!UUID.test(id)) return <p>{messages.tickets.offline.noneText}</p>;
  return <TicketScreen registrationId={id} initial={null} />;
}

/** Reads the file id from the address, then shows the ticket this phone stored for it. */
export function OfflineTicket() {
  // Opened with network, this page also refreshes its own offline copy.
  useEffect(() => {
    void prepareOffline();
  }, []);
  return (
    <Suspense fallback={<p role="status">{messages.tickets.offline.reading}</p>}>
      <Inner />
    </Suspense>
  );
}
