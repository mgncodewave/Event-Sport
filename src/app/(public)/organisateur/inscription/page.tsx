import type { Metadata } from "next";
import { AuthShell } from "@/components/app/auth-shell";
import { OrganizerSignup } from "@/features/staff/organizer-signup";
import { messages } from "@/messages/fr";

const t = messages.staff.organizerSignup;
export const metadata: Metadata = { title: t.title };

/** E3: public request for an organizer space; examined by the platform team once the address is verified. */
export default function OrganizerSignupPage() {
  return (
    <AuthShell title={t.title} lead={t.lead} otherSpace="participant">
      <OrganizerSignup />
    </AuthShell>
  );
}
