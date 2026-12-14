import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getAuthContext } from "@/server/auth/guards";

/**
 * The receipt of a paid file: the latest one still valid, on its own page (/recus/[id], E2). Row security gives the
 * owner their own receipts only: somebody else's file is simply not found (T05).
 */
export default async function FileReceiptPage({ params }: PageProps<"/inscriptions/[id]/recu">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const context = await getAuthContext();
  if (!context) redirect(`/connexion?suite=${encodeURIComponent(`/inscriptions/${id}/recu`)}`);
  const { data } = await context.supabase
    .from("receipts")
    .select("id")
    .eq("registration_id", id)
    .order("status")
    .order("number", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) notFound();
  redirect(`/recus/${data.id}`);
}
