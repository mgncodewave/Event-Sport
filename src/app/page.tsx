import Link from "next/link";
import { Mail, Phone } from "lucide-react";
import { SiteHeader } from "@/components/app/site-header";
import { Button } from "@/components/ui/button";
import { Bib, TricolorRule } from "@/components/ui/layout";
import { Stadium } from "@/components/ui/stadium";
import { officialContact } from "@/config/contact";
import { messages } from "@/messages/fr";

const t = messages.home;

/** Provisional home page (P01 → P03 visual identity): the stadium hero. Replaced by S01 in P04. */
export default function HomePage() {
  return (
    <div className="min-h-dvh bg-white p-2 sm:p-3">
      <Stadium className="flex min-h-[calc(100dvh-1rem)] flex-col rounded-[1.75rem] sm:min-h-[calc(100dvh-1.5rem)] sm:rounded-[2.25rem]">
        <SiteHeader wide tone="clear" logoAlt={t.logoAlt} />
        <main
          id="contenu"
          className="page-wide grid flex-1 items-center gap-12 py-10 md:py-14 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:gap-8 lg:py-16"
        >
          <div className="flex flex-col items-start">
            <h1 className="h-hero">{t.title}</h1>
            <TricolorRule onDark className="my-5 w-32" />
            <p className="max-w-lg text-lg text-white/90 md:text-xl">{t.lead}</p>
            <p className="glass mt-6 flex items-center gap-3 px-4 py-3 text-sm text-white/90">
              <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-gold" />
              {t.provisional}
            </p>
            <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Button asChild>
                <Link href="/connexion">{t.signIn}</Link>
              </Button>
              <Button asChild variant="light">
                <Link href="/staff/connexion">{t.staffArea}</Link>
              </Button>
            </div>
          </div>
          <div className="hidden justify-center lg:flex">
            <Bib />
          </div>
          <section aria-label={t.stepsLabel} className="lg:col-span-2">
            <ol className="grid gap-3 md:grid-cols-3 md:gap-4">
              {t.steps.map((step, index) => (
                <li key={step.title} className="glass flex items-start gap-4 p-5">
                  <span aria-hidden className="num-display text-5xl text-gold">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-lg font-bold">{step.title}</p>
                    <p className="text-white/80">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </main>
        <footer className="border-t border-white/15 py-5 text-sm">
          <div className="page-wide flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-6">
            <span className="text-white/80">
              {messages.app.organization} · {messages.app.tagline}
            </span>
            <span className="flex flex-wrap gap-x-6 sm:ml-auto">
              <a
                href={`tel:${officialContact.phoneE164}`}
                className="inline-flex min-h-11 items-center gap-2 underline"
              >
                <Phone aria-hidden className="size-4" />
                {officialContact.phoneDisplay}
              </a>
              <a href={`mailto:${officialContact.email}`} className="inline-flex min-h-11 items-center gap-2 underline">
                <Mail aria-hidden className="size-4" />
                {officialContact.email}
              </a>
            </span>
          </div>
        </footer>
      </Stadium>
    </div>
  );
}
