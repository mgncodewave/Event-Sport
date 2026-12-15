import type { Metadata } from "next";
import { PublicShell } from "@/components/app/public-shell";
import { HelpTopics } from "@/features/help/help-topics";
import { sec_help } from "@/messages/sections/help";

const t = sec_help.public;

export const metadata: Metadata = {
  title: t.metaTitle,
  description: t.lead,
  alternates: { canonical: "/aide" },
};

/** Help for participants (and future organizers): each feature step by step. Static, so it is cached for offline use. */
export default function HelpPage() {
  return (
    <PublicShell current="help" width="narrow" title={t.title} lead={t.lead}>
      <HelpTopics topics={t.topics} />
    </PublicShell>
  );
}
