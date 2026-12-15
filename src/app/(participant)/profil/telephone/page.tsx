import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { Card } from "@/components/ui/layout";
import { PhoneChangeForm } from "@/features/auth/phone-change-form";
import { getAuthContext } from "@/server/auth/guards";
import { phoneLoginEnabled } from "@/server/auth/phone-login";
import { sec_phoneChange } from "@/messages/sections/phoneChange";

const messages = { phoneChange: sec_phoneChange } as const;

export const metadata: Metadata = { title: messages.phoneChange.title, robots: { index: false } };
export const instant = false;

export default async function PhoneChangePage() {
  await connection(); // read the environment per request, never at build time (D-059)
  if (!phoneLoginEnabled()) redirect("/profil"); // no SMS on the hosted platform (D-112)
  if (!(await getAuthContext())) redirect("/connexion?suite=/profil/telephone");
  if (!phoneLoginEnabled()) redirect("/profil"); // no SMS on the hosted platform (D-112)
  return (
    <PageShell title={messages.phoneChange.title} lead={messages.phoneChange.lead} width="narrow">
      <Card className="max-w-form">
        <PhoneChangeForm />
      </Card>
    </PageShell>
  );
}
