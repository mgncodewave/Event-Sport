import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StaffDashboard } from "@/features/staff/dashboard";
import { AppError } from "@/lib/errors";
import { requireRole } from "@/server/auth/guards";
import { loadEventPulse } from "@/server/dashboard/queries";
import { canCreateEvents, canSeeMoney } from "@/server/events/page-guard";
import { listEvents, loadEvent } from "@/server/events/queries";
import { sec_staff } from "@/messages/sections/staff";

const messages = { staff: sec_staff } as const;

export const metadata: Metadata = { title: messages.staff.homeTitle, robots: { index: false } };
export const instant = false;

const STAFF_ROLES = ["event_manager", "document_verifier", "finance", "communication", "platform_admin"] as const;

/** Staff console home. Guarded by the proxy AND here (doc 09 §6.4). */
export default async function StaffHomePage() {
  const context = await requireRole(STAFF_ROLES).catch((error: unknown) => {
    if (error instanceof AppError)
      redirect(`/staff/connexion?raison=${error.code === "INTERDIT" ? "acces" : "second_facteur"}`);
    throw error;
  });

  const events = await listEvents(context.supabase);
  const now = new Date();
  const next = events
    .filter((e) => e.firstStart && new Date(e.firstStart) >= now && e.status !== "cancelled" && e.status !== "closed")
    .sort((a, b) => (a.firstStart ?? "").localeCompare(b.firstStart ?? ""))[0];
  const detail = next ? await loadEvent(context.supabase, next.id) : null;
  const focus = detail
    ? {
        detail,
        ...(await loadEventPulse(context.supabase, detail.event.id, canSeeMoney(context, detail.event.id), now)),
      }
    : null;
  return (
    <StaffDashboard
      events={events}
      roles={context.roles.map((grant) => ({
        key: `${grant.role}-${grant.organizationId}-${grant.eventId ?? "all"}`,
        role: grant.role,
      }))}
      canCreate={canCreateEvents(context)}
      now={now}
      focus={focus}
    />
  );
}
