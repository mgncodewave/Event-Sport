import { CheckCircle2, ClipboardCheck, Mail, Phone, QrCode, Smartphone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { HomeNav } from "@/components/app/home-nav";
import { Button } from "@/components/ui/button";
import { Bib, TricolorRule } from "@/components/ui/layout";
import { SportScene } from "@/components/ui/sport-scene";
import { Stadium } from "@/components/ui/stadium";
import { TrackScene } from "@/components/ui/track-scene";
import { officialContact } from "@/config/contact";
import { messages } from "@/messages/fr";
import { PageEnter } from "@/components/app/page-enter";

const t = messages.home;
const stepIcons = [ClipboardCheck, Smartphone, QrCode] as const;

/**
 * The hero picture: the athletics track in its own rounded panel, the bib floating in front and two cards that
 * overlap the panel edge (what the platform does, in one picture). Drawn in SVG, nothing to download. Decorative.
 */
function HeroArt() {
  return (
    <div aria-hidden className="relative isolate mx-auto w-full max-w-xl lg:max-w-none">
      <div className="relative min-h-[28rem] overflow-hidden rounded-[1.75rem] border border-white/15 bg-night shadow-lift lg:min-h-[32rem]">
        <TrackScene />
        <div className="absolute inset-x-0 bottom-0 h-2/5 bg-linear-to-t from-night/85 to-transparent" />
      </div>
      <div className="absolute inset-0 grid place-items-center motion-safe:animate-[float-slow_7s_ease-in-out_infinite_alternate]">
        <Bib size="lg" />
      </div>
      <div className="absolute top-8 -left-4 flex items-center gap-3 rounded-card border border-white/20 bg-night/90 px-4 py-3 shadow-lift lg:-left-10">
        <span className="grid size-10 place-items-center rounded-full bg-green">
          <CheckCircle2 className="size-6" />
        </span>
        <span className="leading-tight">
          <span className="block font-bold">{t.cards.payment.title}</span>
          <span className="block text-sm text-white/80">{t.cards.payment.text}</span>
        </span>
      </div>
      <div className="absolute -right-4 bottom-2 flex items-center gap-3 rounded-card border border-white/20 bg-night/90 px-4 py-3 shadow-lift lg:-right-6">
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

/** Phone version of the hero picture: the track panel with the bib, short enough to keep the sign-in button in view. */
function HeroArtCompact() {
  return (
    <div
      aria-hidden
      className="relative mt-10 grid h-64 w-full place-items-center overflow-hidden rounded-[1.75rem] border border-white/15 bg-night shadow-lift md:hidden"
    >
      <TrackScene />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-night/85 to-transparent" />
      <div className="relative scale-[0.54]">
        <div className="motion-safe:animate-[float-slow_7s_ease-in-out_infinite_alternate]">
          <Bib size="md" />
        </div>
      </div>
    </div>
  );
}

/** Provisional home page (P01 → P03 visual identity): the stadium hero. Replaced by S01 in P04. */
export default function HomePage() {
  return (
    <PageEnter className="min-h-dvh bg-royal p-2 sm:p-3">
      <Stadium className="flex min-h-[calc(100dvh-1rem)] flex-col rounded-[1.75rem] sm:min-h-[calc(100dvh-1.5rem)] sm:rounded-[2.25rem]">
        <SportScene net />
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
            <Button asChild size="sm" variant="light" className="whitespace-nowrap">
              <a href={`tel:${officialContact.phoneE164}`}>
                <Phone aria-hidden className="size-4" />
                <span className="max-sm:sr-only">{t.footer.contact}</span>
              </a>
            </Button>
          </div>
        </header>
        <main id="contenu" className="flex-1">
          <div className="page-wide grid items-center gap-10 py-8 md:py-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-12 lg:py-14">
            <div className="flex flex-col items-start">
              <h1 className="h-hero text-[clamp(3.25rem,1.1rem+8.2vw,7rem)] lg:text-[clamp(3.5rem,0.5rem+5.6vw,5.75rem)]">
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
              <Button asChild className="mt-8 w-full sm:w-auto">
                <Link href="/connexion">{t.signIn}</Link>
              </Button>
              <HeroArtCompact />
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
                    className="glass lift reveal group relative overflow-hidden p-6 hover:border-gold/60 md:after:absolute md:after:top-1/2 md:after:-right-4 md:after:z-10 md:after:w-4 md:after:border-t-2 md:after:border-dashed md:after:border-white/40 md:last:after:hidden"
                  >
                    <span
                      aria-hidden
                      className="num-display absolute top-2 right-4 text-[5rem] leading-none text-transparent [-webkit-text-stroke:2px_rgb(252_171_10/0.55)] md:text-[6.5rem]"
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
          <div className="page-wide grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr]">
            <div className="flex flex-col items-start gap-3">
              <span className="flex items-center gap-3 font-display text-2xl leading-none font-extrabold tracking-wide uppercase">
                <Image src="/logo-sporting241.png" alt="" width={36} height={36} className="size-9" />
                {messages.app.organization}
              </span>
              <p className="max-w-xs text-white/80">{messages.app.tagline}</p>
              {/* The navigation pills are hidden below 1024 px: the organizer space stays reachable from here only there. */}
              <Link href="/staff/connexion" className="inline-flex min-h-11 items-center underline lg:hidden">
                {t.staffArea}
              </Link>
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
          </div>
          <p className="page-wide mt-6 text-white/70">
            © 2026 {messages.app.organization}. {t.footer.rights}
          </p>
        </footer>
      </Stadium>
    </PageEnter>
  );
}
