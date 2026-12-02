import { CheckCircle2, ClipboardCheck, Mail, Phone, QrCode, Smartphone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { HomeNav } from "@/components/app/home-nav";
import { Button } from "@/components/ui/button";
import { Bib, TricolorRule } from "@/components/ui/layout";
import { Stadium } from "@/components/ui/stadium";
import { officialContact } from "@/config/contact";
import { messages } from "@/messages/fr";

const t = messages.home;
const stepIcons = [ClipboardCheck, Smartphone, QrCode] as const;

/** The bib with two floating glass cards: what the platform does, in one picture. Decorative only. */
function HeroArt() {
  return (
    <div
      aria-hidden
      className="relative mx-auto w-fit py-8 motion-safe:animate-[float-slow_7s_ease-in-out_infinite_alternate]"
    >
      <Bib size="lg" />
      <div className="glass absolute top-2 -left-10 flex items-center gap-3 px-4 py-3 shadow-lift sm:-left-24">
        <span className="grid size-10 place-items-center rounded-full bg-green">
          <CheckCircle2 className="size-6" />
        </span>
        <span className="leading-tight">
          <span className="block font-bold">{t.cards.payment.title}</span>
          <span className="block text-sm text-white/80">{t.cards.payment.text}</span>
        </span>
      </div>
      <div className="glass absolute -right-8 bottom-4 flex items-center gap-3 px-4 py-3 shadow-lift sm:-right-20">
        <span className="grid size-10 place-items-center rounded-full bg-cta text-navy">
          <QrCode className="size-6" />
        </span>
        <span className="leading-tight">
          <span className="block font-bold">{t.cards.ticket.title}</span>
          <span className="block text-sm text-white/80">{t.cards.ticket.text}</span>
        </span>
      </div>
    </div>
  );
}

/** Provisional home page (P01 → P03 visual identity): the stadium hero. Replaced by S01 in P04. */
export default function HomePage() {
  return (
    <div className="min-h-dvh bg-white p-2 sm:p-3">
      <Stadium className="flex min-h-[calc(100dvh-1rem)] flex-col rounded-[1.75rem] sm:min-h-[calc(100dvh-1.5rem)] sm:rounded-[2.25rem]">
        <header>
          <div className="page-wide flex min-h-20 items-center justify-between gap-4 pt-2 md:pt-4">
            <Link href="/" className="flex min-h-11 items-center gap-3">
              <Image
                src="/logo-sporting241.png"
                alt={t.logoAlt}
                width={44}
                height={44}
                className="size-10 md:size-11"
              />
              <span className="font-display text-[1.65rem] leading-none font-extrabold tracking-wide whitespace-nowrap uppercase md:text-3xl">
                {messages.app.name}
              </span>
            </Link>
            <HomeNav />
            <Button asChild size="sm" className="whitespace-nowrap">
              <Link href="/connexion">{t.signIn}</Link>
            </Button>
          </div>
        </header>
        <main id="contenu" className="flex-1">
          <div className="page-wide grid items-center gap-10 py-8 md:py-12 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-6 lg:py-14">
            <div className="flex flex-col items-start">
              <h1 className="h-hero text-[clamp(3.25rem,1.1rem+8.2vw,7rem)]">
                {t.headline.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </h1>
              <TricolorRule onDark className="my-6 w-32" />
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
            <div className="hidden md:block">
              <HeroArt />
            </div>
          </div>

          <section id="comment" aria-label={t.stepsLabel} className="page-wide scroll-mt-6 pb-10 md:pb-14">
            <ol className="grid gap-4 md:grid-cols-3">
              {t.steps.map((step, index) => {
                const Icon = stepIcons[index] ?? QrCode;
                return (
                  <li
                    key={step.title}
                    className="glass group relative overflow-hidden p-6 transition-[transform,border-color] hover:border-gold/60 motion-safe:hover:-translate-y-1 md:after:absolute md:after:top-1/2 md:after:-right-4 md:after:z-10 md:after:w-4 md:after:border-t-2 md:after:border-dashed md:after:border-white/40 md:last:after:hidden"
                  >
                    <span
                      aria-hidden
                      className="num-display absolute -top-2 right-3 text-[7.5rem] text-transparent [-webkit-text-stroke:2px_rgb(252_171_10/0.55)]"
                    >
                      {index + 1}
                    </span>
                    <span className="mb-5 grid size-12 place-items-center rounded-2xl bg-cta text-navy">
                      <Icon aria-hidden className="size-6" />
                    </span>
                    <p className="text-xl font-bold">{step.title}</p>
                    <p className="mt-1 text-white/80">{step.text}</p>
                  </li>
                );
              })}
            </ol>
          </section>
        </main>
        <footer className="border-t border-white/15 bg-night/40 py-8 text-sm">
          <div className="page-wide grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr]">
            <div className="flex flex-col items-start gap-3">
              <span className="flex items-center gap-3 font-display text-2xl leading-none font-extrabold tracking-wide uppercase">
                <Image src="/logo-sporting241.png" alt="" width={36} height={36} className="size-9" />
                {messages.app.organization}
              </span>
              <p className="max-w-xs text-white/80">{messages.app.tagline}</p>
            </div>
            <div className="flex flex-col items-start gap-1">
              <p className="mb-1 font-bold">{t.footer.contact}</p>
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
            </div>
            <div className="flex flex-col items-start gap-1">
              <p className="mb-1 font-bold">{t.footer.links}</p>
              <Link href="/connexion" className="inline-flex min-h-11 items-center underline">
                {t.signIn}
              </Link>
              <Link href="/staff/connexion" className="inline-flex min-h-11 items-center underline">
                {t.staffArea}
              </Link>
            </div>
          </div>
          <p className="page-wide mt-6 text-white/70">
            © 2026 {messages.app.organization}. {t.footer.rights}
          </p>
        </footer>
      </Stadium>
    </div>
  );
}
