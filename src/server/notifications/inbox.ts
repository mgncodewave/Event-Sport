import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/** Rows written before the catalogue existed carry a kind only. */
const legacyTitles: Record<string, string> = {
  "seat.reserved": "Place réservée",
  "registration.received": "Dossier reçu",
  "registration.validated": "Dossier validé",
  "payment.confirmed": "Paiement confirmé",
  "payment.failed": "Paiement refusé",
  "payment.expired": "Paiement expiré",
  "documents.refused": "Document à refaire",
  "event.changed": "Événement modifié",
  "event.cancelled": "Événement annulé",
};

export interface InboxItem {
  id: number;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  createdAt: string;
  read: boolean;
}

export interface Inbox {
  profileId: string;
  unread: number;
  items: InboxItem[];
}

/** The signed-in person's notifications. Row security restricts the reads to their own rows. */
export async function loadInbox(supabase: SupabaseClient<Database>, profileId: string, limit = 20): Promise<Inbox> {
  const [{ data: rows }, { data: unread }] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, kind, title, body, href, created_at, read_at")
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase.rpc("notifications_unread_count"),
  ]);
  return {
    profileId,
    unread: unread ?? 0,
    items: (rows ?? []).map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title ?? legacyTitles[r.kind] ?? "Notification",
      body: r.body ?? "Ouvre ton espace pour voir le détail.",
      href: r.href,
      createdAt: r.created_at,
      read: r.read_at !== null,
    })),
  };
}
