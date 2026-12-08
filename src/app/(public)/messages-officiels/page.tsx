import { Mail, Phone, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { PublicShell } from "@/components/app/public-shell";
import { notificationSender } from "@/config/notifications";
import { recogniseMessages as t } from "@/messages/notifications";

export const metadata: Metadata = {
  title: t.title,
  description: t.intro,
  alternates: { canonical: notificationSender.recognisePath },
};

/**
 * "Comment reconnaître nos messages" (annexe E of the security sheet, SEC-27). The channels come from the configuration
 * only: nothing invented, nothing repeated here.
 */
export default function OfficialMessagesPage() {
  const { contact } = notificationSender;
  return (
    <PublicShell current="none" width="narrow" title={t.title}>
      <div className="flex flex-col gap-8">
        <p className="text-lg">{t.intro}</p>
        <ul className="flex flex-col gap-3">
          {t.points.map((point) => (
            <li key={point} className="flex items-start gap-3">
              <ShieldCheck aria-hidden className="mt-1 size-5 shrink-0 text-forest" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
        <section aria-labelledby="official-channels" className="flex flex-col gap-3">
          <h2 id="official-channels" className="h-sub">
            {t.channels.title}
          </h2>
          <p>
            {t.channels.sender} : <strong>{notificationSender.name}</strong>
          </p>
          <ul className="flex flex-wrap gap-x-6 gap-y-1">
            <li>
              <a
                href={`tel:${contact.phoneE164}`}
                className="press inline-flex min-h-11 items-center gap-2 font-bold text-forest underline underline-offset-4"
              >
                <Phone aria-hidden className="size-5" />
                {contact.phoneDisplay}
              </a>
            </li>
            <li>
              <a
                href={`mailto:${contact.email}`}
                className="press inline-flex min-h-11 items-center gap-2 font-bold break-all text-forest underline underline-offset-4"
              >
                <Mail aria-hidden className="size-5" />
                {contact.email}
              </a>
            </li>
          </ul>
        </section>
      </div>
    </PublicShell>
  );
}
