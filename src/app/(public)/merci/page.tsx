import { CalendarDays, CheckCircle2, HelpCircle, Mail, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/components/app/public-shell";
import { officialContact } from "@/config/contact";
import { sec_thanks } from "@/messages/sections/thanks";

const messages = { thanks: sec_thanks } as const;

const t = messages.thanks;

export const metadata: Metadata = {
  title: t.title,
  description: t.metaDescription,
  robots: { index: false },
};

/** Thank-you page after a contact request: confirms, repeats the response-time promise, suggests where to go next. */
export default function ThanksPage() {
  return (
    <PublicShell current="none" width="narrow" title={t.title}>
      <div className="flex flex-col gap-6">
        <p className="flex items-start gap-3 rounded-card bg-green-bg p-5 text-lg text-green-ink">
          <CheckCircle2 aria-hidden className="mt-0.5 size-6 shrink-0" />
          {t.lead(officialContact.responseDelay)}
        </p>
        <p className="text-muted">{t.noWhatsapp}</p>
        <ul className="flex flex-wrap gap-x-6 gap-y-1">
          <li>
            <a
              href={`tel:${officialContact.phoneE164}`}
              className="press inline-flex min-h-11 items-center gap-2 font-bold text-forest underline underline-offset-4"
            >
              <Phone aria-hidden className="size-5" />
              {officialContact.phoneDisplay}
            </a>
          </li>
          <li>
            <a
              href={`mailto:${officialContact.email}`}
              className="press inline-flex min-h-11 items-center gap-2 font-bold break-all text-forest underline underline-offset-4"
            >
              <Mail aria-hidden className="size-5 shrink-0" />
              {officialContact.email}
            </a>
          </li>
        </ul>
        <h2 className="h-sub mt-4">{t.next}</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          <li>
            <Link
              href="/evenements"
              className="press lift flex min-h-16 items-center gap-3 rounded-card border border-line bg-surface p-4 font-bold"
            >
              <CalendarDays aria-hidden className="size-6 text-forest" />
              {t.events}
            </Link>
          </li>
          <li>
            <Link
              href="/#faq"
              className="press lift flex min-h-16 items-center gap-3 rounded-card border border-line bg-surface p-4 font-bold"
            >
              <HelpCircle aria-hidden className="size-6 text-forest" />
              {t.faq}
            </Link>
          </li>
        </ul>
      </div>
    </PublicShell>
  );
}
