import type { Metadata } from "next";
import { AuthShell } from "@/components/app/auth-shell";
import { StaffLogin } from "@/features/staff/staff-login";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { totpFactors } from "@/server/auth/mfa";
import { safeNextPath } from "@/server/auth/staff-paths";
import { sec_staff } from "@/messages/sections/staff";

const messages = { staff: sec_staff } as const;

export const metadata: Metadata = { title: messages.staff.loginTitle, robots: { index: false } };
export const instant = false;

const t = messages.staff;

/** Staff sign-in (doc 09 §6.2). A signed-in staff member at aal1 goes straight to the TOTP step. */
export default async function StaffLoginPage({ searchParams }: PageProps<"/staff/connexion">) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.suite === "string" ? params.suite : null, "/staff");
  const reason =
    typeof params.raison === "string" && params.raison in t.reasons ? (params.raison as keyof typeof t.reasons) : null;

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const { data: isStaff } = data?.claims ? await supabase.rpc("has_staff_grant") : { data: false };
  const resume = data?.claims && isStaff && (reason === "second_facteur" || reason === "email_verifie");
  const initialStep = resume ? ((await totpFactors(supabase)).verified.length ? "verify" : "enroll") : "password";

  return (
    <AuthShell
      title={t.loginTitle}
      lead={t.loginLead}
      otherSpace="participant"
      notice={
        reason && (
          <p role="status" className="rounded-field bg-warning-bg px-4 py-3 text-warning">
            {t.reasons[reason]}
          </p>
        )
      }
    >
      <StaffLogin initialStep={initialStep} next={next} />
    </AuthShell>
  );
}
