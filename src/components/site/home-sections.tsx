import { ArrowRight, CheckCircle2, Clock, MessageCircle, Phone, Plus, Star } from "lucide-react";
import type { ReactNode } from "react";
import Image from "next/image";
import { ContactForm } from "@/components/site/contact-form";
import { officialContact } from "@/config/contact";
import { reviews } from "@/config/reviews";
import { teamPhoto } from "@/config/team";
import { sec_home } from "@/messages/sections/home";
import { sec_app } from "@/messages/sections/app";

const messages = { home: sec_home, app: sec_app } as const;

const t = messages.home;

/** Head of a home section: the title in the display face, an optional lead and an optional action on the right. */
export function SectionHead({
  id,
  title,
  lead,
  action,
}: {
  id: string;
  title: string;
  lead?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 border-t border-white/15 pt-6 md:mb-8 md:flex-row md:items-end md:justify-between">
      <div className="max-w-3xl">
        <h2 id={id} className="h-section">
          {title}
        </h2>
        {lead && <p className="mt-3 max-w-2xl text-white/90 md:text-lg">{lead}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** Case studies: real events only. One board per event: what was at stake, what the platform did, the result. */
export function CaseStudies() {
  return (
    <section id="etudes-de-cas" aria-labelledby="cas" className="page-wide scroll-mt-6 pb-14 md:pb-20">
      <SectionHead id="cas" title={t.cases.title} lead={t.cases.lead} />
      <ul className="flex flex-col gap-6">
        {t.cases.items.map((item) => (
          <li key={item.name} className="grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-12">
            <div>
              <p className="bib-label inline-flex items-center gap-1.5 rounded-tag bg-coral px-2 py-1 text-night">
                <Clock aria-hidden className="size-3.5" />
                {t.cases.current}
              </p>
              <h3 className="mt-4 font-display text-[clamp(2rem,1.2rem+3vw,3.25rem)] leading-none font-bold text-balance">
                {item.name}
              </h3>
              <p className="mt-3 text-white/85">
                {item.sport} · {item.period}
              </p>
            </div>
            <dl className="grid gap-5">
              <div>
                <dt className="font-semibold text-lime">{t.caseBoard.challenge}</dt>
                <dd className="mt-1 text-lg text-white/90">{item.challenge}</dd>
              </div>
              <div>
                <dt className="font-semibold text-lime">{t.caseBoard.solution}</dt>
                <dd>
                  <ul className="mt-2 flex flex-col gap-2">
                    {item.solution.map((line) => (
                      <li key={line} className="flex gap-3 text-white/90">
                        <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-lime" />
                        {line}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
              <div className="border-t border-white/15 pt-4">
                <dt className="font-semibold text-coral">{t.caseBoard.result}</dt>
                <dd className="mt-1 text-white/90">{item.result}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Real reviews from src/config/reviews.ts. Nothing is shown while there is none (no empty section). */
export function Reviews() {
  if (reviews.length === 0) return null;
  return (
    <section aria-labelledby="avis" className="page-wide pb-14 md:pb-20">
      <SectionHead id="avis" title={t.reviews.title} />
      <ul data-elastic className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-2">
        {reviews.map((review) => (
          <li
            key={`${review.author}-${review.date}`}
            className="w-80 shrink-0 snap-start border-l-2 border-lime py-1 pl-5"
          >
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
    </section>
  );
}

/** Team photo: shown only once a real photo is set in src/config/team.ts. */
export function Team() {
  if (!teamPhoto) return null;
  return (
    <section aria-labelledby="equipe" className="page-wide pb-10 md:pb-14">
      <SectionHead id="equipe" title={t.team.title} />
      <figure>
        <Image
          src={teamPhoto.src}
          alt={teamPhoto.alt}
          width={teamPhoto.width}
          height={teamPhoto.height}
          sizes="(min-width: 1280px) 76rem, 100vw"
          className="h-auto w-full rounded-card"
        />
        <figcaption className="py-3 text-white/85">{teamPhoto.caption}</figcaption>
      </figure>
    </section>
  );
}

/** Questions on the right, a short aside on the left that leads to the contact form. Also given as FAQPage data. */
export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-titre" className="page-wide scroll-mt-6 pb-14 md:pb-20">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
        <div className="lg:sticky lg:top-8 lg:self-start">
          <SectionHead id="faq-titre" title={t.faq.title} />
          <p className="text-white/90">{t.faqAside.lead}</p>
          <a
            href="#contact"
            className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-lime underline underline-offset-4"
          >
            {t.faqAside.cta}
            <ArrowRight aria-hidden className="size-4" />
          </a>
        </div>
        <div className="flex flex-col border-t border-white/15 lg:mt-6">
          {t.faq.items.map((item, index) => (
            <details key={item.q} name="faq" className="expand group border-b border-white/15" open={index === 0}>
              <summary className="flex min-h-16 cursor-pointer items-center gap-4 py-4 pr-1 text-lg font-semibold">
                <span className="min-w-0 flex-1 break-words">{item.q}</span>
                <Plus aria-hidden className="expand-icon size-5 shrink-0 text-lime" />
              </summary>
              <p className="max-w-3xl pb-5 text-white/85">{item.a}</p>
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
      <div className="grid gap-8 border-t border-white/15 pt-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14">
        <div>
          <h2 id="contact-titre" className="h-section">
            {t.contact.title}
          </h2>
          <p className="mt-4 text-white/90">{t.contact.lead}</p>
          <p className="mt-5 inline-flex items-center gap-2 font-semibold text-lime">
            <Clock aria-hidden className="size-5" />
            {t.contact.promise(officialContact.responseDelay)}
          </p>
          <ul className="mt-5 flex flex-col gap-1">
            <li>
              <a href={`tel:${officialContact.phoneE164}`} className="inline-flex min-h-11 items-center gap-3">
                <Phone aria-hidden className="size-5 text-lime" />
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
                className="inline-flex min-h-11 items-center gap-3"
              >
                <MessageCircle aria-hidden className="size-5 text-lime" />
                <span className="underline underline-offset-4">WhatsApp</span>
              </a>
            </li>
          </ul>
        </div>
        <div className="rounded-card bg-ink-2 p-5 md:p-8">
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
