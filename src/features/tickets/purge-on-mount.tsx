"use client";

import { useEffect } from "react";
import { purgeLocalTickets } from "./store";

/** The sign-in page is where a signed-out phone lands (sign-out, expired session): nothing of a ticket stays behind (P08). */
export function PurgeTicketsOnMount() {
  useEffect(() => {
    void purgeLocalTickets();
  }, []);
  return null;
}
