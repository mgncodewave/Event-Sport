import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/app/page-shell";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/fr";

const t = messages.notFound;
export const metadata: Metadata = { title: t.title, robots: { index: false } };

/** 404 in French. Also shown when someone asks for an event they have no right to see (existence is not revealed). */
export default function NotFound() {
  return (
    <PageShell title={t.title} lead={t.lead} width="page">
      <Button asChild className="self-start">
        <Link href="/">{t.home}</Link>
      </Button>
    </PageShell>
  );
}
