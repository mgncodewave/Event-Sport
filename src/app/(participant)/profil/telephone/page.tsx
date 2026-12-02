import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { Card } from "@/components/ui/layout";
import { PhoneChangeForm } from "@/features/auth/phone-change-form";
import { getAuthContext } from "@/server/auth/guards";
import { messages } from "@/messages/fr";

export const metadata: Metadata = { title: messages.phoneChange.title, robots: { index: false } };
export const instant = false;

export default async function PhoneChangePage() {
  if (!(await getAuthContext())) redirect("/connexion?suite=/profil/telephone");
  return (
    <PageShell title={messages.phoneChange.title} lead={messages.phoneChange.lead} width="narrow">
      <Card className="max-w-form">
        <PhoneChangeForm />
      </Card>
    </PageShell>
  );
}
