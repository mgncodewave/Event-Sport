import { AlertTriangle } from "lucide-react";
import { sec_legal } from "@/messages/sections/legal";

const messages = { legal: sec_legal } as const;

type Document = typeof messages.legal.notice | typeof messages.legal.privacy;

/** A legal page: the provisional warning first (clearly marked), then the sections in reading order. */
export function LegalDocument({ document }: { document: Document }) {
  return (
    <article className="flex max-w-prose flex-col gap-8">
      <p role="note" className="flex items-start gap-3 rounded-field bg-warning-bg px-4 py-3 font-medium text-warning">
        <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0" />
        {messages.legal.provisional}
      </p>
      {document.sections.map((section) => (
        <section key={section.title} className="flex flex-col gap-2">
          <h2 className="h-sub">{section.title}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </section>
      ))}
      <p className="text-sm text-muted">{messages.legal.updated}</p>
    </article>
  );
}
