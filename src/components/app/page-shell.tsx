import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { SiteHeader } from "@/components/app/site-header";
import { SportScene } from "@/components/ui/sport-scene";
import { Stadium } from "@/components/ui/stadium";
import { TricolorRule } from "@/components/ui/layout";
import { cn } from "@/lib/cn";
import { PageEnter } from "@/components/app/page-enter";
import { ParticipantHelpLink } from "@/features/help/participant-help-link";
import { NotificationBellSlot } from "@/features/notifications/bell-slot";

const widths = { wide: "page-wide", page: "page", narrow: "page-narrow" } as const;

/**
 * Frame of every signed-in page: navy header, a stadium band with the page title, then the working area on pale
 * paper. Same gutters and rhythm everywhere (see globals.css), so spacing adapts per screen size in one place.
 */
export function PageShell({
  title,
  lead,
  back,
  badges,
  actions,
  width = "wide",
  header,
  footer,
  bell = true,
  children,
}: {
  title: string;
  lead?: string;
  back?: { href: string; label: string };
  badges?: ReactNode;
  actions?: ReactNode;
  width?: keyof typeof widths;
  /** Replaces the plain navy header (the public site brings its own, with navigation). */
  header?: ReactNode;
  /** Closes the frame under the working area (the public footer). */
  footer?: ReactNode;
  /** Notification bell of the signed-in header (off on pages that must work without network or session). */
  bell?: boolean;
  children: ReactNode;
}) {
  const container = widths[width];
  return (
    <div className="min-h-dvh bg-forest p-2 sm:p-3">
      <div className="flex min-h-[calc(100dvh-1rem)] flex-col overflow-hidden rounded-[1.75rem] bg-surface sm:min-h-[calc(100dvh-1.5rem)] sm:rounded-[2.25rem]">
        {header ?? (
          <SiteHeader width={width}>
            <ParticipantHelpLink />
            {bell && (
              <Suspense fallback={null}>
                <NotificationBellSlot />
              </Suspense>
            )}
          </SiteHeader>
        )}
        <PageEnter as="main" id="contenu" className="flex flex-1 flex-col">
          <Stadium band sports>
            <div className={cn(container, "flex flex-col gap-3 py-7 md:py-10 lg:py-12")}>
              {back && (
                <Link
                  href={back.href}
                  className="inline-flex min-h-11 items-center gap-1.5 self-start text-white/85 underline underline-offset-4 hover:text-white"
                >
                  <ArrowLeft aria-hidden className="size-4" />
                  {back.label}
                </Link>
              )}
              <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between md:gap-8">
                <div className="min-w-0">
                  <h1 className="h-section break-words">{title}</h1>
                  <TricolorRule onDark />
                  {lead && <p className="max-w-prose text-white/85 md:text-lg">{lead}</p>}
                  {badges && <div className="mt-3 flex flex-wrap gap-2">{badges}</div>}
                </div>
                {actions && <div className="flex shrink-0 flex-wrap gap-3">{actions}</div>}
              </div>
            </div>
          </Stadium>
          <div className="paper relative isolate flex-1">
            <SportScene tone="light" />
            <div className={cn(container, "flex flex-col gap-(--space-stack) py-8 md:py-10 lg:py-12")}>{children}</div>
          </div>
        </PageEnter>
        {footer}
      </div>
    </div>
  );
}
