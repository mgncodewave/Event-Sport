import type { Metadata } from "next";
import { AuthShell } from "@/components/app/auth-shell";
import { EmailCheck } from "@/features/staff/email-check";
import { formatDayTime } from "@/lib/dates";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sec_staff } from "@/messages/sections/staff";

const messages = { staff: sec_staff } as const;

const t = messages.staff.emailCheck;
export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

const STATES = ["invalide", "verifie", "change"] as const;

/**
 * E3: verification screen. Outside the staff gate on purpose (under /staff/connexion): an unverified organizer has no
 * role yet, and a person who just asked for an account is not signed in. Reads only the caller's own status.
 */
export default async function EmailCheckPage({ searchParams }: PageProps<"/staff/connexion/verifier-email">) {
  const params = await searchParams;
  const raw = typeof params.lien === "string" ? params.lien : typeof params.etat === "string" ? params.etat : null;
  const state = STATES.find((s) => s === raw) ?? null;

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const { data } = claims?.claims ? await supabase.rpc("my_email_status") : { data: null };
  const status = data?.[0] ?? null;

  return (
    <AuthShell title={t.title} lead={t.lead} otherSpace="participant">
      <EmailCheck
        signedIn={Boolean(status)}
        email={status?.email ?? null}
        verified={Boolean(status?.verified)}
        pendingEmail={status?.pending_email ?? null}
        graceUntil={status?.grace_until ? formatDayTime(new Date(status.grace_until)) : null}
        staff={Boolean(status?.staff)}
        state={state}
      />
    </AuthShell>
  );
}
