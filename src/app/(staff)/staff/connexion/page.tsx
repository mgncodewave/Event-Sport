import type { Metadata } from "next";
import { SiteHeader } from "@/components/app/site-header";
import { Card, TricolorRule } from "@/components/ui/layout";
import { StaffLogin } from "@/features/staff/staff-login";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/server/auth/staff-paths";
import { messages } from "@/messages/fr";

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
  const initialStep = data?.claims && isStaff && reason === "second_facteur" ? "verify" : "password";

  return (
    <>
      <SiteHeader />
      <main id="contenu" className="mx-auto w-full max-w-md px-4 py-8">
        <h1 className="h-section">{t.loginTitle}</h1>
        <TricolorRule />
        <p className="mb-6 text-muted">{t.loginLead}</p>
        {reason && (
          <p role="status" className="mb-4 rounded-[14px] bg-warning-bg px-4 py-3 text-warning">
            {t.reasons[reason]}
          </p>
        )}
        <Card>
          <StaffLogin initialStep={initialStep} next={next} />
        </Card>
      </main>
    </>
  );
}
