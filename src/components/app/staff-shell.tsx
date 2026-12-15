import { ArrowLeft, ExternalLink, Phone } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { BrandLogo } from "@/components/app/brand-logo";
import { PageEnter } from "@/components/app/page-enter";
import { StaffNav } from "@/components/app/staff-nav";
import { StaffHelpButton } from "@/features/help/help-button";
import { NotificationBellSlot } from "@/features/notifications/bell-slot";
import { officialContact } from "@/config/contact";
import { getAuthContext } from "@/server/auth/guards";
import { sec_staff } from "@/messages/sections/staff";

const messages = { staff: sec_staff } as const;

const t = messages.staff.nav;

/**
 * Frame of the back-office (D-107, after the brand board and the dashboard models): the brand border around a night
 * surface lit by two soft glows (lime, coral); a dark side menu with the current page in a lime pill; a slim top bar;
 * the page in the night theme (`.theme-night`), so every card, field and badge of the back-office turns to the night plates.
 * On phones and tablets the menu becomes a row of pills under the brand.
 */
export async function StaffShell({
  title,
  lead,
  back,
  badges,
  actions,
  help = true,
  children,
}: {
  title: string;
  lead?: string;
  back?: { href: string; label: string };
  badges?: ReactNode;
  actions?: ReactNode;
  /** Show the "Aide sur cette page" button (off on the help center itself). */
  help?: boolean;
  children: ReactNode;
}) {
  // The page has already checked access; this only decides whether the administration entry is shown.
  const roles = (await getAuthContext())?.roles ?? [];
  const admin = roles.some((grant) => grant.role === "platform_admin");
  const manager = roles.some((grant) => grant.role === "event_manager" && !grant.eventId);
  return (
    <div className="min-h-dvh bg-forest p-2 sm:p-3">
      <div className="relative isolate flex min-h-[calc(100dvh-1rem)] flex-col overflow-hidden rounded-[1.75rem] bg-night text-white sm:min-h-[calc(100dvh-1.5rem)] sm:rounded-[2.25rem] lg:flex-row">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -top-40 left-1/4 size-[34rem] rounded-full bg-lime/10 blur-3xl" />
          <div className="absolute -right-32 bottom-0 size-[28rem] rounded-full bg-coral/10 blur-3xl" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(11_23_20/0.2),rgb(5_13_11/0.6))]" />
        </div>
        <aside className="shrink-0 border-b border-white/8 bg-ink/85 p-3 backdrop-blur sm:p-4 lg:w-64 lg:border-r lg:border-b-0 lg:p-5 xl:w-72">
          <div className="flex flex-col gap-3 lg:sticky lg:top-5 lg:h-[calc(100dvh-4rem)] lg:gap-7">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <Link href="/staff" className="flex min-h-11 items-center">
                <BrandLogo />
              </Link>
              <div className="flex items-center gap-1">
                <Suspense fallback={null}>
                  <NotificationBellSlot />
                </Suspense>
                <Link
                  href="/"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-3 text-sm text-white/85 hover:bg-white/10 hover:text-white lg:hidden"
                >
                  <span className="max-[380px]:sr-only">{t.site}</span>
                  <ExternalLink aria-hidden className="size-3.5" />
                </Link>
              </div>
            </div>
            <div className="lg:hidden">
              <StaffNav variant="top" admin={admin} manager={manager} />
            </div>
            <div className="hidden lg:block">
              <p className="mb-2 px-4 text-sm font-semibold text-white/85">{t.section}</p>
              <StaffNav variant="side" admin={admin} manager={manager} />
            </div>
            <div className="mt-auto hidden flex-col gap-3 lg:flex">
              <div className="border-t border-white/10 pt-4">
                <p className="text-sm font-semibold">{t.help}</p>
                <a
                  href={`tel:${officialContact.phoneE164}`}
                  className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm text-white/90 underline underline-offset-4 hover:text-lime"
                >
                  <Phone aria-hidden className="size-4" />
                  {officialContact.phoneDisplay}
                </a>
              </div>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="hidden min-h-16 items-center justify-end gap-4 border-b border-white/8 px-8 lg:flex">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 px-4 text-sm font-semibold text-white/90 hover:border-lime hover:text-lime"
            >
              {t.site}
              <ExternalLink aria-hidden className="size-3.5" />
            </Link>
          </div>
          <PageEnter
            as="main"
            id="contenu"
            className="theme-night flex min-w-0 flex-1 flex-col gap-(--space-stack) px-4 py-6 sm:px-6 lg:px-8 lg:py-8 xl:px-10"
          >
            <header className="relative isolate overflow-hidden rounded-[1.75rem] border border-white/10 bg-[radial-gradient(90%_140%_at_100%_0%,rgb(184_242_59/0.16),transparent_55%),radial-gradient(70%_120%_at_0%_100%,rgb(255_112_77/0.12),transparent_60%),linear-gradient(160deg,#13261f,#08120f)] p-5 shadow-soft sm:p-6 lg:p-8">
              <span aria-hidden className="pointer-events-none absolute inset-0 -z-10 hidden overflow-hidden xl:block">
                <span className="absolute -top-4 -right-24 h-6 w-80 -rotate-[24deg] bg-lime/70" />
                <span className="absolute top-6 -right-24 h-2.5 w-80 -rotate-[24deg] bg-coral/80" />
              </span>
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-8">
                <div className="min-w-0">
                  {back ? (
                    <Link
                      href={back.href}
                      className="mb-2 inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-lime underline-offset-4 hover:underline"
                    >
                      <ArrowLeft aria-hidden className="size-4" />
                      {back.label}
                    </Link>
                  ) : null}
                  <h1 className="h-section break-words">{title}</h1>
                  {lead && <p className="mt-2 max-w-prose text-muted md:text-lg">{lead}</p>}
                  {badges && <div className="mt-3 flex flex-wrap gap-2">{badges}</div>}
                </div>
                {actions || help ? (
                  <div className="flex shrink-0 flex-wrap gap-3">
                    {help ? <StaffHelpButton /> : null}
                    {actions}
                  </div>
                ) : null}
              </div>
            </header>
            {children}
          </PageEnter>
        </div>
      </div>
    </div>
  );
}
