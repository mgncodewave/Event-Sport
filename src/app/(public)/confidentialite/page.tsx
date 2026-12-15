import type { Metadata } from "next";
import { PublicShell } from "@/components/app/public-shell";
import { LegalDocument } from "@/features/catalog/legal-document";
import { sec_legal } from "@/messages/sections/legal";

const messages = { legal: sec_legal } as const;

export const metadata: Metadata = {
  title: messages.legal.privacy.title,
  alternates: { canonical: "/confidentialite" },
};

/** Politique de confidentialité: provisional text, to be reviewed by a lawyer before the site opens to the public. */
export default function PrivacyPage() {
  return (
    <PublicShell current="none" width="narrow" title={messages.legal.privacy.title}>
      <LegalDocument document={messages.legal.privacy} />
    </PublicShell>
  );
}
