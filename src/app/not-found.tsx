import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/app/site-header";
import { Button } from "@/components/ui/button";
import { TricolorRule } from "@/components/ui/layout";
import { messages } from "@/messages/fr";

const t = messages.notFound;
export const metadata: Metadata = { title: t.title, robots: { index: false } };

/** 404 in French. Also shown when someone asks for an event they have no right to see (existence is not revealed). */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="contenu" className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-8">
        <h1 className="h-section">{t.title}</h1>
        <TricolorRule />
        <p className="text-muted">{t.lead}</p>
        <Button asChild className="self-start">
          <Link href="/">{t.home}</Link>
        </Button>
      </main>
    </>
  );
}
