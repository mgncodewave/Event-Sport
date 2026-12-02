import Image from "next/image";
import { Mail, Phone } from "lucide-react";
import { TricolorRule } from "@/components/ui/layout";
import { officialContact } from "@/config/contact";
import { messages } from "@/messages/fr";

/** Provisional home page (P01): proves the full chain (fonts, tokens, image, headers). Replaced by S01 in P04. */
export default function HomePage() {
  return (
    <main id="contenu" className="flex min-h-dvh flex-col bg-gradient-to-b from-blue-deep to-navy-2 text-white">
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 px-4 py-16 text-center">
        <Image src="/logo-sporting241.png" alt={messages.home.logoAlt} width={128} height={128} priority />
        <div className="flex flex-col items-center">
          <h1 className="h-hero">{messages.home.title}</h1>
          <TricolorRule />
          <p className="max-w-prose text-lg">{messages.home.lead}</p>
        </div>
        <p className="rounded-[14px] bg-white/10 px-4 py-3">{messages.home.provisional}</p>
      </div>
      <footer className="border-t border-white/15 px-4 py-6 text-sm">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-2 sm:flex-row sm:justify-center sm:gap-6">
          <span>
            {messages.app.organization} · {messages.app.tagline}
          </span>
          <a href={`tel:${officialContact.phoneE164}`} className="inline-flex min-h-11 items-center gap-2 underline">
            <Phone aria-hidden className="size-4" />
            {officialContact.phoneDisplay}
          </a>
          <a href={`mailto:${officialContact.email}`} className="inline-flex min-h-11 items-center gap-2 underline">
            <Mail aria-hidden className="size-4" />
            {officialContact.email}
          </a>
        </div>
      </footer>
    </main>
  );
}
