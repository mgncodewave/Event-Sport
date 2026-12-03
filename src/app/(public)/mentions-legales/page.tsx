import type { Metadata } from "next";
import { PublicShell } from "@/components/app/public-shell";
import { LegalDocument } from "@/features/catalog/legal-document";
import { messages } from "@/messages/fr";

export const metadata: Metadata = {
  title: messages.legal.notice.title,
  alternates: { canonical: "/mentions-legales" },
};

/** Mentions légales: provisional text, to be reviewed by a lawyer before the site opens to the public. */
export default function LegalNoticePage() {
  return (
    <PublicShell current="none" width="narrow" title={messages.legal.notice.title}>
      <LegalDocument document={messages.legal.notice} />
    </PublicShell>
  );
}
