import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Bib, TricolorRule } from "@/components/ui/layout";
import { Stadium } from "@/components/ui/stadium";
import { messages } from "@/messages/fr";

/**
 * Sign-in layout. Phone: a stadium banner with the title, the form card overlapping its lower edge.
 * Laptop and up: a framed stadium panel on the left (title, bib), the form on a clean white side on the right.
 */
export function AuthShell({
  title,
  lead,
  notice,
  children,
}: {
  title: string;
  lead: string;
  notice?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main
      id="contenu"
      className="min-h-dvh bg-white p-2 sm:p-3 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-3"
    >
      <Stadium className="rounded-[1.75rem] sm:rounded-[2.25rem] lg:min-h-[calc(100dvh-1.5rem)]">
        <div className="flex h-full flex-col gap-10 px-5 pt-5 pb-16 sm:px-8 sm:pt-7 lg:justify-between lg:gap-0 lg:px-12 lg:py-10">
          <Link href="/" className="flex min-h-11 items-center gap-3 self-start">
            <Image src="/logo-sporting241.png" alt="" width={40} height={40} className="size-9 md:size-10" />
            <span className="font-display text-[1.65rem] leading-none font-extrabold tracking-wide uppercase md:text-3xl">
              {messages.app.name}
            </span>
          </Link>
          <Bib className="hidden self-center lg:flex" />
          <div>
            <h1 className="h-section">{title}</h1>
            <TricolorRule onDark />
            <p className="max-w-md text-white/85 md:text-lg">{lead}</p>
          </div>
        </div>
      </Stadium>
      <div className="flex items-start justify-center px-2 pb-10 sm:px-4 lg:items-center lg:py-12">
        <div className="relative z-10 flex w-full max-w-form flex-col gap-4 max-lg:-mt-10">
          {notice}
          <div className="rounded-card border border-line bg-white p-5 shadow-soft sm:p-7 lg:border-transparent lg:p-0 lg:shadow-none">
            {children}
          </div>
          <p className="text-center text-sm text-muted lg:pt-6">
            {messages.app.organization} · {messages.app.tagline}
          </p>
        </div>
      </div>
    </main>
  );
}
