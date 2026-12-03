import { Mail, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { officialContact } from "@/config/contact";
import { cn } from "@/lib/cn";
import { messages } from "@/messages/fr";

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
          <span className="flex items-center gap-3 font-display text-2xl leading-none font-extrabold tracking-wide uppercase">
            <Image src="/logo-sporting241.png" alt="" width={36} height={36} className="size-9" />
            {messages.app.organization}
          </span>
          <p className="max-w-xs text-white/80">{messages.app.tagline}</p>
        </div>
        <nav aria-label={t.explore} className="flex flex-col items-start">
          <p className="mb-1 font-bold">{t.explore}</p>
          <Link href="/evenements" className={linkClass}>
            {t.events}
          </Link>
          <Link href="/#comment" className={linkClass}>
            {t.how}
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
      <p className="page-wide pb-8 text-white/70">
        © 2026 {messages.app.organization}. {t.rights}
      </p>
    </footer>
  );
}
