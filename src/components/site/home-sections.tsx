import { CheckCircle2, Clock, MessageCircle, Phone, Plus, Quote, Star } from "lucide-react";
import Image from "next/image";
import { TricolorRule } from "@/components/ui/layout";
import { ContactForm } from "@/components/site/contact-form";
import { officialContact } from "@/config/contact";
import { reviews } from "@/config/reviews";
import { teamPhoto } from "@/config/team";
import { messages } from "@/messages/fr";

const t = messages.home;

/** Case studies: real events only; a case "in progress" says so and promises verified figures afterwards. */
export function CaseStudies() {
  return (
    <section id="etudes-de-cas" aria-labelledby="cas" className="page-wide scroll-mt-6 pb-10 md:pb-14">
      <h2 id="cas" className="h-section">
        {t.cases.title}
      </h2>
      <TricolorRule onDark />
      <p className="mb-6 max-w-2xl text-white/85">{t.cases.lead}</p>
      <ul className="grid gap-4 md:grid-cols-2">
        {t.cases.items.map((item) => (
          <li key={item.name}>
            <details className="expand glass group p-0" open>
              <summary className="press flex min-h-14 cursor-pointer items-start justify-between gap-4 rounded-card p-5 md:p-6">
                <span>
                  <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-coral px-2.5 py-0.5 text-xs font-bold text-night">
                    <Clock aria-hidden className="size-3.5" />
                    {t.cases.current}
                  </span>
                  <span className="block font-display text-2xl font-bold uppercase">{item.name}</span>
                  <span className="block text-sm text-white/80">
                    {item.sport} · {item.period}
                  </span>
                </span>
                <Plus aria-hidden className="expand-icon mt-1 size-6 shrink-0 text-lime" />
              </summary>
              <div className="px-5 pb-6 md:px-6">
                <p className="text-white/90">{item.challenge}</p>
                <ul className="mt-4 flex flex-col gap-2">
                  {item.solution.map((line) => (
                    <li key={line} className="flex items-start gap-2">
                      <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-lime" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 border-t border-white/15 pt-4 text-sm font-medium text-white/80">{item.result}</p>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Real reviews from src/config/reviews.ts; an honest notice while there is none. */
export function Reviews() {
  return (
    <section aria-labelledby="avis" className="page-wide pb-10 md:pb-14">
      <h2 id="avis" className="h-section">
        {t.reviews.title}
      </h2>
      <TricolorRule onDark />
      {reviews.length === 0 ? (
        <p className="glass flex items-start gap-3 px-5 py-6 text-white/90">
          <Quote aria-hidden className="mt-0.5 size-5 shrink-0 text-lime" />
          {t.reviews.empty}
        </p>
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
              <p className="text-sm text-white/75">{review.role}</p>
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

/** Five questions, each card grows open in place. Also given to search engines as FAQPage data. */
export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-titre" className="page-wide scroll-mt-6 pb-10 md:pb-14">
      <h2 id="faq-titre" className="h-section">
        {t.faq.title}
      </h2>
      <TricolorRule onDark />
      <div className="flex flex-col gap-3">
        {t.faq.items.map((item, index) => (
          <details key={item.q} name="faq" className="expand glass" open={index === 0}>
            <summary className="press flex min-h-14 cursor-pointer items-center justify-between gap-4 rounded-card px-5 py-4 text-lg font-bold">
              {item.q}
              <Plus aria-hidden className="expand-icon size-6 shrink-0 text-lime" />
            </summary>
            <p className="max-w-3xl px-5 pb-5 text-white/90">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/** Contact: the form, the response-time promise and the direct channels (WhatsApp, phone). */
export function Contact() {
  return (
    <section id="contact" aria-labelledby="contact-titre" className="page-wide scroll-mt-6 pb-12 md:pb-16">
      <div className="glass grid gap-8 p-5 md:p-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-12">
        <div>
          <h2 id="contact-titre" className="h-section">
            {t.contact.title}
          </h2>
          <TricolorRule onDark />
          <p className="text-white/90">{t.contact.lead}</p>
          <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-lime px-4 py-2 font-bold text-night">
            <Clock aria-hidden className="size-5" />
            {t.contact.promise(officialContact.responseDelay)}
          </p>
          <ul className="mt-6 flex flex-col gap-2">
            <li>
              <a
                href={`tel:${officialContact.phoneE164}`}
                className="press inline-flex min-h-11 items-center gap-2 rounded-full underline underline-offset-4"
              >
                <Phone aria-hidden className="size-5 text-lime" />
                {t.contact.orCall} : {officialContact.phoneDisplay}
              </a>
            </li>
            <li>
              <a
                href={`https://wa.me/${officialContact.whatsappDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="press inline-flex min-h-11 items-center gap-2 rounded-full underline underline-offset-4"
              >
                <MessageCircle aria-hidden className="size-5 text-lime" />
                WhatsApp
              </a>
            </li>
          </ul>
        </div>
        <ContactForm />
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
