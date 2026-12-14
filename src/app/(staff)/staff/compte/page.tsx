import type { Metadata } from "next";
import { StaffShell } from "@/components/app/staff-shell";
import { Card } from "@/components/ui/layout";
import { EmailChangeForm } from "@/features/staff/email-change-form";
import { guardStaffPage } from "@/server/events/page-guard";
import { messages } from "@/messages/fr";

const t = messages.staff.account;
export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/** The staff member's own account: the e-mail address (verified before it takes effect). */
export default async function StaffAccountPage() {
  const context = await guardStaffPage([
    "event_manager",
    "document_verifier",
    "finance",
    "communication",
    "platform_admin",
  ]);
  const { data } = await context.supabase.from("profiles").select("email").eq("id", context.userId).maybeSingle();
  return (
    <StaffShell title={t.title}>
      <Card>
        <h2 className="h-sub">{t.emailTitle}</h2>
        <p>
          {t.emailCurrent} <strong>{data?.email ?? "—"}</strong>
        </p>
        <EmailChangeForm />
      </Card>
    </StaffShell>
  );
}
