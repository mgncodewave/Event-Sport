import { ArrowRight, CheckCircle2, Clock, MessageCircle, Phone, Plus, Quote, Star } from "lucide-react";
import type { ReactNode } from "react";
import Image from "next/image";
import { TricolorRule } from "@/components/ui/layout";
import { ContactForm } from "@/components/site/contact-form";
import { officialContact } from "@/config/contact";
import { reviews } from "@/config/reviews";
import { teamPhoto } from "@/config/team";
import { messages } from "@/messages/fr";

const t = messages.home;

/**
 * Head of a home section (D-107): a numbered lime eyebrow, the title in the display face, an optional lead and an
 * optional action on the right. Gives every section the same editorial rhythm as the brand board.
 */
export function SectionHead({
  id,
  index,
  eyebrow,
  title,
  lead,
  action,
}: {
  id: string;
  index: number;
  eyebrow: string;
  title: string;
  lead?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-5 md:mb-10 md:flex-row md:items-end md:justify-between">
      <div className="max-w-3xl">
        <p className="mb-3 inline-flex items-center gap-3 text-sm font-bold tracking-[0.14em] text-lime uppercase">
          <span aria-hidden className="num-display text-base text-white/85">
            {String(index).padStart(2, "0")}
          </span>
          <span aria-hidden className="h-px w-8 bg-lime" />
          {eyebrow}
        </p>
        <h2 id={id} className="h-section">
          {title}
        </h2>
        {lead && <p className="mt-3 max-w-2xl text-white/90 md:text-lg">{lead}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** What the platform does, as a lime band across the page: true features only, no figure, no claim. */
export function FeatureBand() {
  return (
    <section data-allow-overflow aria-label={t.bandLabel} className="relative my-4 overflow-hidden py-2 md:my-8">
      <div className="relative -rotate-1 bg-lime py-4 text-night shadow-glow md:-rotate-2 md:py-5">
        <ul className="page-wide grid grid-cols-2 gap-x-4 gap-y-2 text-center md:flex md:flex-wrap md:items-center md:justify-center md:gap-x-10">
          {t.band.map((item, index) => (
            <li
              key={item}
              className="flex items-center justify-center gap-10 font-display text-base font-bold uppercase md:text-2xl"
            >
              {index > 0 && <span aria-hidden className="hidden size-2.5 rotate-45 bg-coral md:block" />}
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Case studies: real events only, as a split board (visual on the left, the challenge and the means on the right). */
export function CaseStudies() {
  return (
    <section id="etudes-de-cas" aria-labelledby="cas" className="page-wide scroll-mt-6 pb-14 md:pb-20">
      <SectionHead id="cas" index={3} eyebrow={t.eyebrows.cases} title={t.cases.title} lead={t.cases.lead} />
      <ul className="flex flex-col gap-6">
        {t.cases.items.map((item) => (
          <li
            key={item.name}
            className="reveal grid overflow-hidden rounded-[1.75rem] border border-white/12 bg-ink/70 shadow-soft lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]"
          >
            <div className="relative isolate flex min-h-64 flex-col justify-end overflow-hidden bg-[radial-gradient(120%_90%_at_10%_0%,rgb(184_242_59/0.28),transparent_55%),radial-gradient(90%_80%_at_100%_100%,rgb(255_112_77/0.3),transparent_60%),linear-gradient(160deg,#12231e,#050d0b)] p-6 pt-32 md:p-8">
              <span aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
                <span className="absolute top-10 -right-16 h-10 w-[140%] -rotate-12 bg-lime/80" />
                <span className="absolute top-24 -right-16 h-4 w-[140%] -rotate-12 bg-coral/80" />
              </span>
              <span className="mb-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-coral px-3 py-1 text-sm font-bold text-night">
                <Clock aria-hidden className="size-3.5" />
                {t.cases.current}
              </span>
              <h3 className="font-display text-[clamp(2rem,1.2rem+3vw,3.4rem)] leading-none font-bold text-balance uppercase">
                {item.name}
              </h3>
              <p className="mt-3 text-white/85">
                {item.sport} · {item.period}
              </p>
            </div>
            <div className="grid gap-6 p-6 md:p-8">
              <div>
                <p className="text-sm font-bold tracking-[0.14em] text-lime uppercase">{t.caseBoard.challenge}</p>
                <p className="mt-2 text-lg text-white/90">{item.challenge}</p>
              </div>
              <div>
                <p className="text-sm font-bold tracking-[0.14em] text-lime uppercase">{t.caseBoard.solution}</p>
                <ul className="mt-3 grid gap-3 sm:grid-cols-3">
                  {item.solution.map((line) => (
                    <li key={line} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                      <CheckCircle2 aria-hidden className="mb-2 size-6 text-lime" />
                      <span className="text-sm leading-snug">{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="flex items-center gap-3 border-t border-white/12 pt-4 text-sm font-medium text-white/90">
                <span className="text-sm font-bold tracking-[0.14em] text-coral uppercase">{t.caseBoard.result}</span>
                {item.result}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Real reviews from src/config/reviews.ts; an honest notice while there is none. */
export function Reviews({ index }: { index: number }) {
  return (
    <section aria-labelledby="avis" className="flex flex-col">
      <SectionHead id="avis" index={index} eyebrow={t.eyebrows.reviews} title={t.reviews.title} />
      {reviews.length === 0 ? (
        <div className="relative flex flex-1 flex-col justify-between gap-6 overflow-hidden rounded-[1.75rem] border border-white/12 bg-white/5 p-6 md:p-8">
          <Quote aria-hidden className="size-14 text-lime" strokeWidth={1.5} />
          <p className="text-lg text-white/90">{t.reviews.empty}</p>
          <p aria-hidden className="flex gap-1 text-white/25">
            {[0, 1, 2, 3, 4].map((i) => (
              <Star key={i} className="size-5" />
            ))}
          </p>
        </div>
      ) : (
        <ul data-elastic className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-2">
          {reviews.map((review) => (
            <li key={`${review.author}-${review.date}`} className="glass w-80 shrink-0 snap-start p-5">
              {review.rating && (
                <p className="flex gap-0.5 text-lime" aria-label={t.reviews.rating(review.rating)}>
                  {Array.from({ length: review.rating }, (_, i) => (
                    <Star key={i} aria-hidden className="size-4 fill-current" />
                  ))}
                </p>
              )}
              <blockquote className="mt-3 text-white/90">« {review.text} »</blockquote>
              <p className="mt-3 text-sm font-bold">{review.author}</p>
              <p className="text-sm text-white/85">{review.role}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Team photo: shown only once a real photo is set in src/config/team.ts. */
export function Team() {
  if (!teamPhoto) return null;
  return (
    <section aria-labelledby="equipe" className="page-wide pb-10 md:pb-14">
      <h2 id="equipe" className="h-section">
        {t.team.title}
      </h2>
      <TricolorRule onDark />
      <figure className="glass overflow-hidden p-2">
        <Image
          src={teamPhoto.src}
          alt={teamPhoto.alt}
          width={teamPhoto.width}
          height={teamPhoto.height}
          sizes="(min-width: 1280px) 76rem, 100vw"
          className="mask-reveal h-auto w-full rounded-card"
        />
        <figcaption className="px-3 py-3 text-white/85">{teamPhoto.caption}</figcaption>
      </figure>
    </section>
  );
}

/** Questions on the right, a sticky aside on the left that leads to the contact form. Also given as FAQPage data. */
export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-titre" className="page-wide scroll-mt-6 pb-14 md:pb-20">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
        <div className="lg:sticky lg:top-8 lg:self-start">
          <SectionHead id="faq-titre" index={6} eyebrow={t.eyebrows.faq} title={t.faq.title} />
          <div className="rounded-[1.75rem] border border-lime/30 bg-lime/10 p-6">
            <MessageCircle aria-hidden className="size-8 text-lime" />
            <p className="mt-3 text-white/90">{t.faqAside.lead}</p>
            <a
              href="#contact"
              className="press mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-lime px-5 font-bold text-night"
            >
              {t.faqAside.cta}
              <ArrowRight aria-hidden className="size-4" />
            </a>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          {t.faq.items.map((item, index) => (
            <details
              key={item.q}
              name="faq"
              className="expand group rounded-2xl border border-white/12 bg-white/5 open:border-lime/50 open:bg-white/8"
              open={index === 0}
            >
              <summary className="press flex min-h-16 cursor-pointer items-center gap-4 rounded-2xl px-5 py-4 text-lg font-bold">
                <span aria-hidden className="num-display w-8 shrink-0 text-lime">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="flex-1">{item.q}</span>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 group-open:bg-lime group-open:text-night">
                  <Plus aria-hidden className="expand-icon size-5" />
                </span>
              </summary>
              <p className="max-w-3xl px-5 pb-5 text-white/85 md:pl-17">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Contact: the form, the response-time promise and the direct channels (WhatsApp, phone). */
export function Contact() {
  return (
    <section id="contact" aria-labelledby="contact-titre" className="page-wide scroll-mt-6 pb-12 md:pb-16">
      <div className="grid overflow-hidden rounded-[2rem] border border-white/12 bg-ink/70 shadow-soft lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="relative isolate overflow-hidden bg-[radial-gradient(110%_80%_at_0%_0%,rgb(184_242_59/0.25),transparent_60%),linear-gradient(170deg,#12231e,#050d0b)] p-6 md:p-10">
          <span aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
            <span className="absolute -bottom-6 -left-10 h-8 w-[140%] -rotate-6 bg-lime/70" />
            <span className="absolute -bottom-12 -left-10 h-3 w-[140%] -rotate-6 bg-coral/70" />
          </span>
          <h2 id="contact-titre" className="h-section">
            {t.contact.title}
          </h2>
          <TricolorRule onDark />
          <p className="text-white/90">{t.contact.lead}</p>
          <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-lime px-4 py-2 font-bold text-night">
            <Clock aria-hidden className="size-5" />
            {t.contact.promise(officialContact.responseDelay)}
          </p>
          <ul className="mt-6 mb-10 flex flex-col gap-2">
            <li>
              <a
                href={`tel:${officialContact.phoneE164}`}
                className="press inline-flex min-h-11 items-center gap-3 rounded-full"
              >
                <span className="grid size-10 place-items-center rounded-full bg-white/10">
                  <Phone aria-hidden className="size-5 text-lime" />
                </span>
                <span className="underline underline-offset-4">
                  {t.contact.orCall} : {officialContact.phoneDisplay}
                </span>
              </a>
            </li>
            <li>
              <a
                href={`https://wa.me/${officialContact.whatsappDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="press inline-flex min-h-11 items-center gap-3 rounded-full"
              >
                <span className="grid size-10 place-items-center rounded-full bg-white/10">
                  <MessageCircle aria-hidden className="size-5 text-lime" />
                </span>
                <span className="underline underline-offset-4">WhatsApp</span>
              </a>
            </li>
          </ul>
        </div>
        <div className="p-6 md:p-10">
          <ContactForm />
        </div>
      </div>
    </section>
  );
}

/** Structured data for search engines: the organisation (LocalBusiness) and the FAQ. Facts only, from the config. */
export function HomeJsonLd({ baseUrl, nonce }: { baseUrl: string; nonce?: string }) {
  const data = [
    {
      "@context": "https://schema.org",
      "@type": "LocalBusiness",
      "@id": `${baseUrl}/#organisation`,
      name: messages.app.name,
      description: t.metaDescription,
      slogan: messages.app.brandSlogan,
      url: baseUrl,
      logo: `${baseUrl}/brand/badge-384.webp`,
      image: `${baseUrl}/og-events-sporting.png`,
      telephone: officialContact.phoneE164,
      email: officialContact.email,
      address: { "@type": "PostalAddress", addressLocality: "Libreville", addressCountry: "GA" },
      areaServed: { "@type": "City", name: "Libreville" },
      currenciesAccepted: "XAF",
      paymentAccepted: "Airtel Money, Moov Money",
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: t.faq.items.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    },
  ];
  return (
    // React writes script text as is: JSON from our own config, "<" escaped so no text can close the element.
    <script type="application/ld+json" nonce={nonce}>
      {JSON.stringify(data).replace(/</g, "\\u003c")}
    </script>
  );
}

const marqueeSports = [
  "Football",
  "Basketball",
  "Handball",
  "Athlétisme",
  "Tennis",
  "Judo",
  "Natation",
  "Cyclisme",
] as const;

/**
 * A slow band of sport names between two sections (a staple of the trending landing pages: big type, constant motion).
 * Decorative: hidden from assistive technology, still under reduced motion.
 */
export function SportsMarquee() {
  const row = [...marqueeSports, ...marqueeSports];
  return (
    <div aria-hidden className="marquee my-2 overflow-hidden border-y border-white/12 py-4">
      <div className="marquee-track flex w-max items-center gap-8 text-3xl font-extrabold tracking-tight text-white/90 sm:text-5xl">
        {[...row, ...row].map((sport, i) => (
          <span key={`${sport}-${i}`} className="flex items-center gap-8">
            {sport}
            <span className="size-3 rounded-full bg-lime" />
          </span>
        ))}
      </div>
    </div>
  );
}
