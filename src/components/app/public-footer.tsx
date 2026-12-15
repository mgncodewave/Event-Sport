import { sec_help } from "@/messages/sections/help";
import { BrandLogo } from "@/components/app/brand-logo";
import { Mail, Phone } from "lucide-react";
import Link from "next/link";
import { MobileActionBar } from "@/components/site/mobile-action-bar";
import { officialContact } from "@/config/contact";
import { cn } from "@/lib/cn";
import { sec_footer } from "@/messages/sections/footer";
import { sec_app } from "@/messages/sections/app";

const messages = { footer: sec_footer, app: sec_app } as const;

const t = messages.footer;

const linkClass = "inline-flex min-h-11 items-center underline underline-offset-4 hover:text-white";

/**
 * Footer of the public site: who we are, where to go, legal pages and the official contact (charte v1.0).
 * `overlay` sits on a stadium surface (home page); `solid` closes a page frame.
 */
export function PublicFooter({ tone = "solid" }: { tone?: "solid" | "overlay" }) {
  return (
    <footer
      aria-label={t.label}
      className={cn("border-t border-white/15 text-sm text-white", tone === "solid" ? "bg-night" : "bg-night/40")}
    >
      <div className="page-wide grid gap-8 py-8 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div className="flex flex-col items-start gap-3">
          <BrandLogo size="lg" />
          <p className="font-display text-sm font-bold tracking-wide text-lime uppercase">{messages.app.brandSlogan}</p>
          <p className="max-w-xs text-white/90">{messages.app.tagline}</p>
        </div>
        <nav aria-label={t.explore} className="flex flex-col items-start">
          <p className="mb-1 font-bold">{t.explore}</p>
          <Link href="/evenements" className={linkClass}>
            {t.events}
          </Link>
          <Link href="/#comment" className={linkClass}>
            {t.how}
          </Link>
          <Link href="/#etudes-de-cas" className={linkClass}>
            {t.cases}
          </Link>
          <Link href="/aide" className={linkClass}>
            {sec_help.navLabel}
          </Link>
          <Link href="/#faq" className={linkClass}>
            {t.faq}
          </Link>
          <Link href="/staff/connexion" className={linkClass}>
            {t.staff}
          </Link>
        </nav>
        <nav aria-label={t.legal} className="flex flex-col items-start">
          <p className="mb-1 font-bold">{t.legal}</p>
          <Link href="/mentions-legales" className={linkClass}>
            {t.legalNotice}
          </Link>
          <Link href="/confidentialite" className={linkClass}>
            {t.privacy}
          </Link>
        </nav>
        <div className="flex flex-col items-start">
          <p className="mb-1 font-bold">{t.contact}</p>
          <a href={`tel:${officialContact.phoneE164}`} className={cn(linkClass, "gap-2")}>
            <Phone aria-hidden className="size-4" />
            {officialContact.phoneDisplay}
          </a>
          <a href={`mailto:${officialContact.email}`} className={cn(linkClass, "gap-2 break-all")}>
            <Mail aria-hidden className="size-4 shrink-0" />
            {officialContact.email}
          </a>
        </div>
      </div>
      <p className="page-wide pb-8 text-white/85">
        © 2026 {messages.app.name}. {t.rights}
      </p>
      {/* Room for the phone action bar, so it never hides the last line. */}
      <div aria-hidden className="h-20 md:hidden" />
      <MobileActionBar />
    </footer>
  );
}
