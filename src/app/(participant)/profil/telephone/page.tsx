import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/app/site-header";
import { Card, TricolorRule } from "@/components/ui/layout";
import { PhoneChangeForm } from "@/features/auth/phone-change-form";
import { getAuthContext } from "@/server/auth/guards";
import { messages } from "@/messages/fr";

export const metadata: Metadata = { title: messages.phoneChange.title, robots: { index: false } };
export const instant = false;

export default async function PhoneChangePage() {
  if (!(await getAuthContext())) redirect("/connexion?suite=/profil/telephone");
  return (
    <>
      <SiteHeader />
      <main id="contenu" className="mx-auto w-full max-w-md px-4 py-8">
        <h1 className="h-section">{messages.phoneChange.title}</h1>
        <TricolorRule />
        <p className="mb-6 text-muted">{messages.phoneChange.lead}</p>
        <Card>
          <PhoneChangeForm />
        </Card>
      </main>
    </>
  );
}
