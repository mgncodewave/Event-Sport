import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/app/site-header";
import { TricolorRule } from "@/components/ui/layout";

/** Frame of the back-office pages: header, optional back link, title, tricolor rule, content. */
export function StaffShell({
  title,
  lead,
  back,
  badges,
  actions,
  children,
}: {
  title: string;
  lead?: string;
  back?: { href: string; label: string };
  badges?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <SiteHeader wide />
      <main id="contenu" className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
        <div className="flex flex-col gap-2">
          {back && (
            <Link
              href={back.href}
              className="inline-flex min-h-11 items-center gap-1.5 self-start text-royal underline"
            >
              <ArrowLeft aria-hidden className="size-4" />
              {back.label}
            </Link>
          )}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="h-section break-words">{title}</h1>
              <TricolorRule />
              {lead && <p className="max-w-prose text-muted">{lead}</p>}
              {badges && <div className="mt-2 flex flex-wrap gap-2">{badges}</div>}
            </div>
            {actions}
          </div>
        </div>
        {children}
      </main>
    </>
  );
}
